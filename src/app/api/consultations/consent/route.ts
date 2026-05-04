import { NextResponse } from "next/server";
import { z } from "zod";
import { toPublicApiError } from "@/lib/api-errors";
import { getCurrentDoctorSession } from "@/lib/auth";
import { clinicalSpecialtySchema } from "@/lib/clinical-note";
import { AI_REVIEW_NOTICE } from "@/lib/constants";
import { encryptStringArray, encryptText } from "@/lib/encryption";
import { requirePilotOnboardingForApi } from "@/lib/pilot";
import {
  buildRetentionDates,
  CONSENT_TERMS_VERSION,
  getConsentText,
  getOrCreatePrivacySettings
} from "@/lib/privacy";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/services/audit.service";
import {
  assertCanCreateConsultation,
  assertFeatureAccess,
  BillingAccessError,
  recordBillableUsage
} from "@/services/billing.service";

export const runtime = "nodejs";

const consentSchema = z.object({
  patientName: z.string().trim().max(120).optional().or(z.literal("")),
  patientCpf: z.string().trim().max(18).optional().or(z.literal("")),
  responsibleName: z.string().trim().max(120).optional().or(z.literal("")),
  responsibleRelation: z.string().trim().max(80).optional().or(z.literal("")),
  patientAge: z.string().trim().max(40).optional().or(z.literal("")),
  patientSex: z.enum(["FEMALE", "MALE", "OTHER", "NOT_INFORMED"]).default("NOT_INFORMED"),
  chiefComplaint: z.string().trim().max(280).optional().or(z.literal("")),
  specialty: clinicalSpecialtySchema.default("clinica_medica"),
  accepted: z.boolean()
});

export async function POST(request: Request) {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  const onboardingResponse = await requirePilotOnboardingForApi(session);
  if (onboardingResponse) return onboardingResponse;

  let payload: z.infer<typeof consentSchema>;

  try {
    payload = consentSchema.parse(await request.json());
  } catch (error) {
    const publicError = toPublicApiError(error, {
      fallbackMessage: "Nao foi possivel registrar o consentimento.",
      invalidPayloadMessage: "Dados de consentimento invalidos."
    });
    return NextResponse.json({ message: publicError.message }, { status: publicError.status });
  }

  if (!payload.accepted) {
    await writeAuditLog({
      action: "CONSENT_RECORDED",
      organizationId: session.user.organizationId,
      doctorId: session.user.id,
      request,
      entityType: "Consent",
      entityId: session.user.id,
      metadata: {
        consentTextVersion: CONSENT_TERMS_VERSION,
        accepted: false,
        hasName: Boolean(payload.patientName),
        hasResponsible: Boolean(payload.responsibleName || payload.responsibleRelation),
        consultationCreated: false
      }
    });

    await writeAuditLog({
      action: "CONSENT_DECLINED",
      organizationId: session.user.organizationId,
      doctorId: session.user.id,
      request,
      entityType: "Consent",
      entityId: session.user.id,
      metadata: {
        consentTextVersion: CONSENT_TERMS_VERSION,
        consultationCreated: false
      }
    });

    return NextResponse.json({
      consultation: null,
      consentDeclined: true
    });
  }

  try {
    await assertCanCreateConsultation(session, request);

    if (payload.specialty !== "clinica_medica") {
      await assertFeatureAccess(
        session.user.organizationId,
        "advanced_templates",
        "Templates avançados estão disponíveis a partir do plano Pro."
      );
    }
  } catch (error) {
    if (error instanceof BillingAccessError) {
      return NextResponse.json(
        { message: error.message, ...error.payload },
        { status: error.statusCode }
      );
    }

    throw error;
  }

  const settings = await getOrCreatePrivacySettings(session.user.id, session.user.organizationId);
  const retentionDates = buildRetentionDates(settings);
  const consentText = getConsentText();
  const acceptedAt = new Date();
  const patient = await prisma.patient.create({
    data: {
      organizationId: session.user.organizationId,
      doctorId: session.user.id,
      name: encryptText(payload.patientName || null),
      age: encryptText(payload.patientAge || null),
      sex: payload.patientSex
    }
  });

  await writeAuditLog({
    action: "PATIENT_CREATED",
    organizationId: session.user.organizationId,
    doctorId: session.user.id,
    request,
    entityType: "Patient",
    entityId: patient.id,
    metadata: {
      hasName: Boolean(payload.patientName),
      hasCpf: Boolean(payload.patientCpf)
    }
  });

  const consultation = await prisma.consultation.create({
    data: {
      doctorId: session.user.id,
      organizationId: session.user.organizationId,
      patientId: patient.id,
      patientName: encryptText(payload.patientName || null),
      patientAge: encryptText(payload.patientAge || null),
      patientSex: payload.patientSex,
      chiefComplaint: encryptText(payload.chiefComplaint || null),
      specialty: payload.specialty,
      status: "DRAFT",
      transcript: encryptText("") ?? "",
      subjective: encryptText("nao informado") ?? "nao informado",
      objective: encryptText("nao informado") ?? "nao informado",
      assessment: encryptText("nao informado") ?? "nao informado",
      plan: encryptText("nao informado") ?? "nao informado",
      uncertainties: encryptStringArray(["nao informado"]),
      missingInformation: encryptStringArray(["nao informado"]),
      suggestedQuestions: encryptStringArray(["nao informado"]),
      missingDataChecklist: encryptStringArray(["nao informado"]),
      aiNotice: AI_REVIEW_NOTICE,
      transcriptRetentionUntil: retentionDates.transcriptRetentionUntil,
      audioRetentionUntil: retentionDates.audioRetentionUntil,
      audioStored: false,
      patientConsent: {
        create: {
          doctorId: session.user.id,
          organizationId: session.user.organizationId,
          patientName: encryptText(payload.patientName || null),
          accepted: payload.accepted,
          acceptedAt,
          termsVersion: CONSENT_TERMS_VERSION,
          consentText,
          ipAddress:
            request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
            request.headers.get("x-real-ip"),
          userAgent: request.headers.get("user-agent")
        }
      },
      consent: {
        create: {
          doctorId: session.user.id,
          organizationId: session.user.organizationId,
          patientId: patient.id,
          patientName: encryptText(payload.patientName || null),
          patientCpf: encryptText(payload.patientCpf || null),
          responsibleName: encryptText(payload.responsibleName || null),
          responsibleRelation: encryptText(payload.responsibleRelation || null),
          accepted: payload.accepted,
          acceptedAt,
          termsVersion: CONSENT_TERMS_VERSION,
          consentTextVersion: CONSENT_TERMS_VERSION,
          consentText,
          ipAddress:
            request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
            request.headers.get("x-real-ip"),
          userAgent: request.headers.get("user-agent")
        }
      }
    }
  });

  await writeAuditLog({
    action: "CONSENT_RECORDED",
    organizationId: session.user.organizationId,
    doctorId: session.user.id,
    consultationId: consultation.id,
    request,
    entityType: "Consent",
    entityId: consultation.id,
    metadata: {
      consentTextVersion: CONSENT_TERMS_VERSION,
      accepted: payload.accepted,
      hasResponsible: Boolean(payload.responsibleName || payload.responsibleRelation)
    }
  });

  await writeAuditLog({
    action: payload.accepted ? "CONSENT_ACCEPTED" : "CONSENT_DECLINED",
    organizationId: session.user.organizationId,
    doctorId: session.user.id,
    consultationId: consultation.id,
    request,
    entityType: "Consent",
    entityId: consultation.id,
    metadata: {
      consentTextVersion: CONSENT_TERMS_VERSION
    }
  });

  await writeAuditLog({
    action: "CONSULTATION_CREATED",
    organizationId: session.user.organizationId,
    doctorId: session.user.id,
    consultationId: consultation.id,
    request,
    entityType: "Consultation",
    entityId: consultation.id,
    metadata: {
      specialty: payload.specialty,
      consentAccepted: payload.accepted
    }
  });

  await recordBillableUsage({
    organizationId: session.user.organizationId,
    doctorId: session.user.id,
    consultationId: consultation.id,
    feature: "consultation",
    units: 1,
    metadata: {
      specialty: payload.specialty
    }
  });

  return NextResponse.json({
    consultation: {
      id: consultation.id,
      consentAccepted: payload.accepted,
      consentAcceptedAt: payload.accepted ? acceptedAt.toISOString() : ""
    }
  });
}

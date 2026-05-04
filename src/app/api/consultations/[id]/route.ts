import { NextResponse } from "next/server";
import { friendlyErrors, toPublicApiError } from "@/lib/api-errors";
import { getCurrentDoctorSession } from "@/lib/auth";
import { scopedConsultationWhere } from "@/lib/authorization";
import { AI_REVIEW_NOTICE } from "@/lib/constants";
import { consultationPayloadSchema } from "@/lib/clinical-note";
import { decryptText, encryptStringArray, encryptText } from "@/lib/encryption";
import { decryptConsultation, encryptedConsultationData } from "@/lib/consultations";
import { requirePilotOnboardingForApi } from "@/lib/pilot";
import { buildRetentionDates, getOrCreatePrivacySettings } from "@/lib/privacy";
import { prisma } from "@/lib/prisma";
import { assertFeatureAccess, BillingAccessError } from "@/services/billing.service";
import { writeAuditLog } from "@/services/audit.service";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  const onboardingResponse = await requirePilotOnboardingForApi(session);
  if (onboardingResponse) return onboardingResponse;

  const { id } = await context.params;
  const consultation = await prisma.consultation.findFirst({
    where: scopedConsultationWhere(session, { id }),
    select: {
      id: true,
      patientId: true,
      patientName: true,
      patientAge: true,
      patientSex: true,
      chiefComplaint: true,
      specialty: true,
      status: true,
      recordingDurationSeconds: true,
      reviewedAt: true,
      exportedAt: true,
      createdAt: true,
      updatedAt: true,
      consent: { select: { accepted: true, acceptedAt: true } },
      patientConsent: { select: { accepted: true, acceptedAt: true } },
      clinicalStructuredData: {
        select: {
          id: true,
          reviewStatus: true,
          validationStatus: true,
          schemaVersion: true,
          updatedAt: true
        }
      }
    }
  });

  if (!consultation) {
    return NextResponse.json({ message: "Consulta nao encontrada." }, { status: 404 });
  }

  const consent = consultation.consent?.accepted
    ? consultation.consent
    : consultation.patientConsent?.accepted
      ? consultation.patientConsent
      : null;

  return NextResponse.json({
    id: consultation.id,
    patient: {
      id: consultation.patientId,
      name: decryptText(consultation.patientName) || "nao informado",
      age: decryptText(consultation.patientAge) || "nao informado",
      sex: consultation.patientSex
    },
    chiefComplaint: decryptText(consultation.chiefComplaint) || "nao informado",
    specialty: consultation.specialty,
    status: consultation.status,
    recordingDurationSeconds: consultation.recordingDurationSeconds,
    consent: {
      accepted: Boolean(consent?.accepted),
      acceptedAt: consent?.acceptedAt?.toISOString() ?? null
    },
    review: {
      reviewedAt: consultation.reviewedAt?.toISOString() ?? null,
      exportedAt: consultation.exportedAt?.toISOString() ?? null
    },
    createdAt: consultation.createdAt.toISOString(),
    updatedAt: consultation.updatedAt.toISOString(),
    structuredData: {
      available: Boolean(consultation.clinicalStructuredData),
      endpoint: `/api/consultations/${consultation.id}/structured-data`,
      id: consultation.clinicalStructuredData?.id ?? null,
      reviewStatus: consultation.clinicalStructuredData?.reviewStatus ?? null,
      validationStatus: consultation.clinicalStructuredData?.validationStatus ?? null,
      schemaVersion: consultation.clinicalStructuredData?.schemaVersion ?? null,
      updatedAt: consultation.clinicalStructuredData?.updatedAt.toISOString() ?? null
    }
  });
}

export async function PUT(request: Request, context: RouteContext) {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  const onboardingResponse = await requirePilotOnboardingForApi(session);
  if (onboardingResponse) return onboardingResponse;

  const { id } = await context.params;

  try {
    const payload = consultationPayloadSchema.parse(await request.json());

    const existing = await prisma.consultation.findFirst({
      where: scopedConsultationWhere(session, { id }),
      include: {
        patient: {
          select: { id: true }
        },
        consent: {
          select: { id: true, accepted: true, acceptedAt: true }
        },
        patientConsent: {
          select: { id: true, accepted: true, acceptedAt: true }
        }
      }
    });

    if (!existing) {
      return NextResponse.json({ message: "Consulta nao encontrada." }, { status: 404 });
    }

    if (!existing.patientConsent?.accepted && !existing.consent?.accepted) {
      return NextResponse.json(
        { message: "Consentimento do paciente obrigatorio antes de salvar." },
        { status: 409 }
      );
    }

    if (payload.specialty !== "clinica_medica") {
      try {
        await assertFeatureAccess(
          session.user.organizationId,
          "advanced_templates",
          "Templates por especialidade estão disponíveis a partir do plano Pro."
        );
      } catch (error) {
        if (error instanceof BillingAccessError) {
          return NextResponse.json(
            { message: error.message, ...error.payload },
            { status: error.statusCode }
          );
        }

        throw error;
      }
    }

    const previous = decryptConsultation(existing);
    const settings = await getOrCreatePrivacySettings(session.user.id, session.user.organizationId);
    const retentionDates = buildRetentionDates(settings);
    const encryptedData = encryptedConsultationData(payload);

    const consultation = await prisma.consultation.update({
      where: { id },
      data: {
        ...encryptedData,
        specialty: payload.specialty,
        patientSex: payload.patientSex,
        status: "REVIEWED",
        aiNotice: AI_REVIEW_NOTICE,
        transcriptRetentionUntil: retentionDates.transcriptRetentionUntil,
        audioRetentionUntil: retentionDates.audioRetentionUntil,
        audioStored: false,
        reviewedAt: new Date()
      }
    });

    if (existing.patientId) {
      await prisma.patient.update({
        where: { id: existing.patientId },
        data: {
          name: encryptText(payload.patientName || null),
          age: encryptText(payload.patientAge || null),
          sex: payload.patientSex
        }
      });
    }

    await prisma.transcript.upsert({
      where: { consultationId: id },
      update: {
        editedText: encryptText(payload.transcript) ?? "",
        updatedAt: new Date()
      },
      create: {
        organizationId: session.user.organizationId,
        doctorId: session.user.id,
        consultationId: id,
        originalText: encryptText(payload.transcript) ?? "",
        editedText: encryptText(payload.transcript) ?? "",
        model: null
      }
    });

    await prisma.clinicalNote.upsert({
      where: { consultationId: id },
      update: {
        subjective: encryptText(payload.subjective) ?? "",
        objective: encryptText(payload.objective) ?? "",
        assessment: encryptText(payload.assessment) ?? "",
        plan: encryptText(payload.plan) ?? "",
        uncertainties: encryptStringArray(payload.uncertainties),
        missingInformation: encryptStringArray(payload.missingInformation),
        suggestedQuestions: encryptStringArray(payload.suggestedQuestions),
        missingDataChecklist: encryptStringArray(payload.missingDataChecklist),
        aiNotice: AI_REVIEW_NOTICE,
        reviewedAt: new Date()
      },
      create: {
        organizationId: session.user.organizationId,
        doctorId: session.user.id,
        consultationId: id,
        subjective: encryptText(payload.subjective) ?? "",
        objective: encryptText(payload.objective) ?? "",
        assessment: encryptText(payload.assessment) ?? "",
        plan: encryptText(payload.plan) ?? "",
        uncertainties: encryptStringArray(payload.uncertainties),
        missingInformation: encryptStringArray(payload.missingInformation),
        suggestedQuestions: encryptStringArray(payload.suggestedQuestions),
        missingDataChecklist: encryptStringArray(payload.missingDataChecklist),
        aiNotice: AI_REVIEW_NOTICE,
        reviewedAt: new Date()
      }
    });

    const changedFields = [
      previous.transcript !== payload.transcript ? "transcript" : null,
      previous.subjective !== payload.subjective ? "subjective" : null,
      previous.objective !== payload.objective ? "objective" : null,
      previous.assessment !== payload.assessment ? "assessment" : null,
      previous.plan !== payload.plan ? "plan" : null
    ].filter(Boolean);

    await writeAuditLog({
      action: "NOTE_EDITED",
      organizationId: session.user.organizationId,
      doctorId: session.user.id,
      consultationId: id,
      request,
      entityType: "ClinicalNote",
      entityId: id,
      metadata: {
        changedFields,
        status: "REVIEWED"
      }
    });

    await writeAuditLog({
      action: "NOTE_REVIEWED",
      organizationId: session.user.organizationId,
      doctorId: session.user.id,
      consultationId: id,
      request,
      entityType: "ClinicalNote",
      entityId: id,
      metadata: { status: "REVIEWED" }
    });

    return NextResponse.json({ consultation });
  } catch (error) {
    const publicError = toPublicApiError(error, {
      fallbackMessage: friendlyErrors.update,
      defaultStatus: 400,
      invalidPayloadMessage: "Dados da consulta invalidos."
    });
    return NextResponse.json({ message: publicError.message }, { status: publicError.status });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  const onboardingResponse = await requirePilotOnboardingForApi(session);
  if (onboardingResponse) return onboardingResponse;

  const { id } = await context.params;

  const existing = await prisma.consultation.findFirst({
    where: scopedConsultationWhere(session, { id }, { includeDeleted: true }),
    select: { id: true, deletedAt: true }
  });

  if (!existing) {
    return NextResponse.json({ message: "Consulta nao encontrada." }, { status: 404 });
  }

  const url = new URL(request.url);
  const hardDelete = url.searchParams.get("hard") === "true";
  const confirm = url.searchParams.get("confirm");

  if (hardDelete) {
    if (session.user.role !== "CLINIC_ADMIN" || confirm !== "EXCLUIR_PERMANENTE") {
      return NextResponse.json(
        { message: "Exclusao permanente restrita a administradores com confirmacao." },
        { status: 403 }
      );
    }

    await writeAuditLog({
      action: "CONSULTATION_HARD_DELETED",
      organizationId: session.user.organizationId,
      doctorId: session.user.id,
      consultationId: id,
      request,
      entityType: "Consultation",
      entityId: id,
      metadata: { permanent: true }
    });

    await prisma.consultation.delete({
      where: { id }
    });

    return NextResponse.json({ ok: true, deleted: "hard" });
  }

  await writeAuditLog({
    action: "CONSULTATION_SOFT_DELETED",
    organizationId: session.user.organizationId,
    doctorId: session.user.id,
    consultationId: id,
    request,
    entityType: "Consultation",
    entityId: id,
    metadata: { permanent: false }
  });

  await prisma.consultation.update({
    where: { id },
    data: {
      deletedAt: existing.deletedAt ?? new Date(),
      deletedById: session.user.id
    }
  });

  return NextResponse.json({ ok: true, deleted: "soft" });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentDoctorSession } from "@/lib/auth";
import { scopedConsultationWhere } from "@/lib/authorization";
import { requirePilotOnboardingForApi } from "@/lib/pilot";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";
import { writeAuditLog } from "@/services/audit.service";

export const runtime = "nodejs";

const generateNoteRequestSchema = z.object({
  transcript: z.string().trim().min(1),
  patientName: z.string().trim().optional(),
  patientAge: z.string().trim().optional(),
  chiefComplaint: z.string().trim().optional(),
  consultationId: z.string().trim().min(1),
  specialty: z.string().trim().default("clinica_medica")
});

const LEGACY_GENERATION_DISABLED_MESSAGE =
  "Geracao legada desativada no modo piloto documental. Use o fluxo estruturado seguro.";

async function auditBlockedLegacyGeneration(input: {
  request: Request;
  organizationId: string;
  doctorId: string;
  consultationId?: string | null;
  errorCode: string;
}) {
  await writeAuditLog({
    action: "NOTE_GENERATED",
    organizationId: input.organizationId,
    doctorId: input.doctorId,
    consultationId: input.consultationId ?? null,
    request: input.request,
    entityType: "ClinicalNote",
    entityId: input.consultationId ?? null,
    metadata: {
      status: "BLOCKED",
      route: "/api/generate-note",
      errorCode: input.errorCode,
      legacyGenerationDisabled: true,
      documentationPilotMode: true
    }
  });
}

export async function POST(request: Request) {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  const onboardingResponse = await requirePilotOnboardingForApi(session);
  if (onboardingResponse) return onboardingResponse;

  const limited = enforceRateLimit(request, {
    namespace: "generate-note-legacy-disabled",
    keyParts: [session.user.organizationId, session.user.id],
    limit: 30,
    windowMs: 60_000
  });

  if (limited) return limited;

  const payload = generateNoteRequestSchema.safeParse(await request.json().catch(() => null));

  if (!payload.success) {
    await auditBlockedLegacyGeneration({
      request,
      organizationId: session.user.organizationId,
      doctorId: session.user.id,
      consultationId: null,
      errorCode: "INVALID_OR_MISSING_CONSULTATION_ID"
    });

    return NextResponse.json(
      { message: "Transcricao e consultationId sao obrigatorios para qualquer geracao." },
      { status: 400 }
    );
  }

  const consultation = await prisma.consultation.findFirst({
    where: scopedConsultationWhere(session, { id: payload.data.consultationId }),
    select: {
      id: true,
      consent: { select: { accepted: true } },
      patientConsent: { select: { accepted: true } }
    }
  });

  if (!consultation) {
    await auditBlockedLegacyGeneration({
      request,
      organizationId: session.user.organizationId,
      doctorId: session.user.id,
      consultationId: null,
      errorCode: "CONSULTATION_NOT_FOUND"
    });

    return NextResponse.json({ message: "Consulta nao encontrada." }, { status: 404 });
  }

  if (!consultation.consent?.accepted && !consultation.patientConsent?.accepted) {
    await auditBlockedLegacyGeneration({
      request,
      organizationId: session.user.organizationId,
      doctorId: session.user.id,
      consultationId: consultation.id,
      errorCode: "CONSENT_REQUIRED"
    });

    return NextResponse.json(
      { message: "Consentimento aceito obrigatorio antes de usar IA." },
      { status: 409 }
    );
  }

  await auditBlockedLegacyGeneration({
    request,
    organizationId: session.user.organizationId,
    doctorId: session.user.id,
    consultationId: consultation.id,
    errorCode: "LEGACY_GENERATION_DISABLED"
  });

  return NextResponse.json(
    {
      code: "legacy_generation_disabled",
      message: LEGACY_GENERATION_DISABLED_MESSAGE
    },
    { status: 410 }
  );
}

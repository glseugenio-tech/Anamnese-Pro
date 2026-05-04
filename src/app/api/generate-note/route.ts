import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentDoctorSession } from "@/lib/auth";
import { friendlyErrors, toPublicApiError } from "@/lib/api-errors";
import { scopedConsultationWhere } from "@/lib/authorization";
import { ClinicalSafetyError } from "@/lib/clinical-safety";
import { clinicalSpecialtySchema } from "@/lib/clinical-note";
import { AI_REVIEW_NOTICE } from "@/lib/constants";
import { encryptStringArray, encryptText } from "@/lib/encryption";
import { requirePilotOnboardingForApi } from "@/lib/pilot";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";
import { writeAuditLog } from "@/services/audit.service";
import { generateStructuredClinicalNote } from "@/services/ai.service";
import {
  assertFeatureAccess,
  BillingAccessError,
  recordBillableUsage
} from "@/services/billing.service";

export const runtime = "nodejs";

const generateNoteRequestSchema = z.object({
  transcript: z.string().trim().min(1),
  patientName: z.string().trim().optional(),
  patientAge: z.string().trim().optional(),
  chiefComplaint: z.string().trim().optional(),
  consultationId: z.string().optional(),
  specialty: clinicalSpecialtySchema.default("clinica_medica")
});

function encryptJson(value: unknown) {
  return encryptText(JSON.stringify(value)) ?? "";
}

export async function POST(request: Request) {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  const onboardingResponse = await requirePilotOnboardingForApi(session);
  if (onboardingResponse) return onboardingResponse;

  const limited = enforceRateLimit(request, {
    namespace: "generate-note",
    keyParts: [session.user.organizationId, session.user.id],
    limit: 30,
    windowMs: 60_000
  });

  if (limited) return limited;

  try {
    const payload = generateNoteRequestSchema.parse(await request.json());
    let consultationMetadata: { id: string; recordingDurationSeconds: number } | null = null;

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

    if (payload.consultationId) {
      const consultation = await prisma.consultation.findFirst({
        where: scopedConsultationWhere(session, { id: payload.consultationId }),
        select: {
          id: true,
          recordingDurationSeconds: true,
          consent: { select: { accepted: true } },
          patientConsent: { select: { accepted: true } }
        }
      });

      if (!consultation) {
        return NextResponse.json({ message: "Consulta nao encontrada." }, { status: 404 });
      }

      if (!consultation.consent?.accepted && !consultation.patientConsent?.accepted) {
        return NextResponse.json(
          { message: "Consentimento aceito obrigatorio antes de usar IA." },
          { status: 409 }
        );
      }

      consultationMetadata = consultation;
    }

    const result = await generateStructuredClinicalNote({
      ...payload,
      durationSeconds: consultationMetadata?.recordingDurationSeconds
    });

    if (payload.consultationId) {
      await prisma.transcript.upsert({
        where: { consultationId: payload.consultationId },
        update: {
          editedText: encryptText(payload.transcript) ?? "",
          updatedAt: new Date()
        },
        create: {
          organizationId: session.user.organizationId,
          doctorId: session.user.id,
          consultationId: payload.consultationId,
          originalText: encryptText(payload.transcript) ?? "",
          editedText: encryptText(payload.transcript) ?? "",
          model: null
        }
      });

      await prisma.clinicalNote.upsert({
        where: { consultationId: payload.consultationId },
        update: {
          subjective: encryptText(result.note.subjective) ?? "",
          objective: encryptText(result.note.objective) ?? "",
          assessment: encryptText(result.note.assessment) ?? "",
          plan: encryptText(result.note.plan) ?? "",
          uncertainties: encryptStringArray(result.note.uncertainties),
          missingInformation: encryptStringArray(result.note.missingInformation),
          suggestedQuestions: encryptStringArray(result.note.suggestedQuestions),
          missingDataChecklist: encryptStringArray(result.note.missingDataChecklist),
          aiNotice: AI_REVIEW_NOTICE
        },
        create: {
          organizationId: session.user.organizationId,
          doctorId: session.user.id,
          consultationId: payload.consultationId,
          subjective: encryptText(result.note.subjective) ?? "",
          objective: encryptText(result.note.objective) ?? "",
          assessment: encryptText(result.note.assessment) ?? "",
          plan: encryptText(result.note.plan) ?? "",
          uncertainties: encryptStringArray(result.note.uncertainties),
          missingInformation: encryptStringArray(result.note.missingInformation),
          suggestedQuestions: encryptStringArray(result.note.suggestedQuestions),
          missingDataChecklist: encryptStringArray(result.note.missingDataChecklist),
          aiNotice: AI_REVIEW_NOTICE
        }
      });

      await prisma.clinicalPipelineRun.upsert({
        where: { consultationId: payload.consultationId },
        update: {
          promptVersion: result.promptVersion,
          model: result.model,
          transcriptRaw: encryptText(result.pipeline.raw_transcription.transcript_raw) ?? "",
          language: result.pipeline.raw_transcription.language,
          durationSeconds: result.pipeline.raw_transcription.duration_seconds,
          speakerSegments: encryptJson(result.pipeline.raw_transcription.speaker_segments),
          transcriptionConfidence:
            result.pipeline.raw_transcription.transcription_confidence ?? null,
          transcriptClean: encryptText(result.pipeline.cleaning.transcript_clean) ?? "",
          clinicalEntities: encryptJson(result.pipeline.entities),
          clinicalOrganization: encryptJson(result.pipeline.organization),
          soapNote: encryptJson(result.pipeline.soap),
          gaps: encryptJson(result.pipeline.gaps),
          complementaryQuestions: encryptJson(result.pipeline.complementary_questions)
        },
        create: {
          organizationId: session.user.organizationId,
          doctorId: session.user.id,
          consultationId: payload.consultationId,
          promptVersion: result.promptVersion,
          model: result.model,
          transcriptRaw: encryptText(result.pipeline.raw_transcription.transcript_raw) ?? "",
          language: result.pipeline.raw_transcription.language,
          durationSeconds: result.pipeline.raw_transcription.duration_seconds,
          speakerSegments: encryptJson(result.pipeline.raw_transcription.speaker_segments),
          transcriptionConfidence:
            result.pipeline.raw_transcription.transcription_confidence ?? null,
          transcriptClean: encryptText(result.pipeline.cleaning.transcript_clean) ?? "",
          clinicalEntities: encryptJson(result.pipeline.entities),
          clinicalOrganization: encryptJson(result.pipeline.organization),
          soapNote: encryptJson(result.pipeline.soap),
          gaps: encryptJson(result.pipeline.gaps),
          complementaryQuestions: encryptJson(result.pipeline.complementary_questions)
        }
      });

      await prisma.consultation.update({
        where: { id: payload.consultationId },
        data: {
          status: "NOTE_GENERATED",
          transcript: encryptText(payload.transcript) ?? "",
          subjective: encryptText(result.note.subjective) ?? "",
          objective: encryptText(result.note.objective) ?? "",
          assessment: encryptText(result.note.assessment) ?? "",
          plan: encryptText(result.note.plan) ?? "",
          uncertainties: encryptStringArray(result.note.uncertainties),
          missingInformation: encryptStringArray(result.note.missingInformation),
          suggestedQuestions: encryptStringArray(result.note.suggestedQuestions),
          missingDataChecklist: encryptStringArray(result.note.missingDataChecklist),
          aiNotice: AI_REVIEW_NOTICE
        }
      });
    }

    await writeAuditLog({
      action: "NOTE_GENERATED",
      organizationId: session.user.organizationId,
      doctorId: session.user.id,
      consultationId: payload.consultationId,
      request,
      entityType: "ClinicalNote",
      entityId: payload.consultationId,
      metadata: {
        model: result.model,
        promptVersion: result.promptVersion,
        specialty: payload.specialty
      }
    });

    await recordBillableUsage({
      organizationId: session.user.organizationId,
      doctorId: session.user.id,
      consultationId: payload.consultationId ?? null,
      feature: "clinical_note",
      units: 1,
      metadata: { model: result.model, promptVersion: result.promptVersion }
    });

    return NextResponse.json({
      note: result.note,
      model: result.model,
      promptVersion: result.promptVersion
    });
  } catch (error) {
    if (error instanceof ClinicalSafetyError) {
      return NextResponse.json(
        {
          message:
            "A nota gerada foi bloqueada por regra de seguranca clinica. Revise a transcricao e gere novamente.",
          issues: error.issues
        },
        { status: 422 }
      );
    }

    const publicError = toPublicApiError(error, {
      fallbackMessage: friendlyErrors.aiNote,
      invalidPayloadMessage: "Transcricao ou dados da consulta invalidos."
    });
    return NextResponse.json({ message: publicError.message }, { status: publicError.status });
  }
}

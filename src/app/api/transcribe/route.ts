import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentDoctorSession } from "@/lib/auth";
import { friendlyErrors, toPublicApiError } from "@/lib/api-errors";
import { scopedConsultationWhere } from "@/lib/authorization";
import { encryptText } from "@/lib/encryption";
import { requirePilotOnboardingForApi } from "@/lib/pilot";
import { getOrCreatePrivacySettings } from "@/lib/privacy";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  assertFeatureAccess,
  BillingAccessError,
  recordBillableUsage
} from "@/services/billing.service";
import { writeAuditLog } from "@/services/audit.service";
import { MAX_AUDIO_BYTES, transcribeClinicalAudio } from "@/services/transcription.service";

export const runtime = "nodejs";

const transcriptionMetadataSchema = z.object({
  consultationId: z.string().min(1),
  durationSeconds: z.coerce.number().int().min(0).default(0),
  source: z.enum(["RECORDING", "UPLOAD"]).default("RECORDING")
});

export async function POST(request: Request) {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  const onboardingResponse = await requirePilotOnboardingForApi(session);
  if (onboardingResponse) return onboardingResponse;

  const limited = enforceRateLimit(request, {
    namespace: "transcription",
    keyParts: [session.user.organizationId, session.user.id],
    limit: 20,
    windowMs: 60_000
  });

  if (limited) return limited;

  try {
    const formData = await request.formData();
    const audio = formData.get("audio");
    const metadata = transcriptionMetadataSchema.parse({
      consultationId: formData.get("consultationId"),
      durationSeconds: formData.get("durationSeconds") || 0,
      source: formData.get("source") || "RECORDING"
    });

    if (!(audio instanceof File)) {
      return NextResponse.json({ message: "Arquivo de audio ausente." }, { status: 400 });
    }

    if (metadata.source === "UPLOAD") {
      try {
        await assertFeatureAccess(
          session.user.organizationId,
          "audio_upload",
          "Upload de áudio está disponível a partir do plano Pro."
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

    const consultation = await prisma.consultation.findFirst({
      where: scopedConsultationWhere(session, { id: metadata.consultationId }),
      select: {
        id: true,
        transcript: true,
        audioRetentionUntil: true,
        consent: { select: { id: true, accepted: true } },
        patientConsent: { select: { id: true, accepted: true } }
      }
    });

    if (!consultation) {
      return NextResponse.json({ message: "Consulta nao encontrada." }, { status: 404 });
    }

    if (!consultation.consent?.accepted && !consultation.patientConsent?.accepted) {
      return NextResponse.json(
        { message: "Consentimento obrigatorio antes da transcricao." },
        { status: 409 }
      );
    }

    if (audio.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { message: "Audio acima de 25 MB. Grave em partes menores para transcrever." },
        { status: 413 }
      );
    }

    const transcription = await transcribeClinicalAudio(audio);
    const settings = await getOrCreatePrivacySettings(session.user.id, session.user.organizationId);
    const shouldRetainAudio =
      settings.audioRetentionDays > 0 && !settings.deleteAudioAfterTranscription;
    const encryptedTranscript = encryptText(transcription.text) ?? "";

    await prisma.audioFile.create({
      data: {
        organizationId: session.user.organizationId,
        doctorId: session.user.id,
        consultationId: metadata.consultationId,
        fileName: audio.name || `consulta-${Date.now()}.webm`,
        mimeType: audio.type || "audio/webm",
        sizeBytes: audio.size,
        durationSeconds: metadata.durationSeconds,
        source: metadata.source,
        stored: false,
        retainedUntil: shouldRetainAudio ? consultation.audioRetentionUntil : null
      }
    });

    await writeAuditLog({
      action: metadata.source === "UPLOAD" ? "AUDIO_UPLOADED" : "RECORDING_FINISHED",
      organizationId: session.user.organizationId,
      doctorId: session.user.id,
      consultationId: metadata.consultationId,
      request,
      entityType: "AudioFile",
      entityId: metadata.consultationId,
      metadata: {
        source: metadata.source,
        sizeBytes: audio.size,
        mimeType: audio.type || "audio/webm",
        durationSeconds: metadata.durationSeconds
      }
    });

    await prisma.transcript.upsert({
      where: { consultationId: metadata.consultationId },
      update: {
        originalText: encryptedTranscript,
        editedText: encryptedTranscript,
        model: transcription.model
      },
      create: {
        organizationId: session.user.organizationId,
        doctorId: session.user.id,
        consultationId: metadata.consultationId,
        originalText: encryptedTranscript,
        editedText: encryptedTranscript,
        model: transcription.model
      }
    });

    await prisma.consultation.update({
      where: { id: metadata.consultationId },
      data: {
        status: "TRANSCRIBED",
        originalTranscript: encryptedTranscript,
        transcript: encryptedTranscript,
        recordingDurationSeconds: metadata.durationSeconds,
        audioStored: false
      }
    });

    await recordBillableUsage({
      organizationId: session.user.organizationId,
      doctorId: session.user.id,
      consultationId: metadata.consultationId,
      feature: "transcription",
      units: Math.max(1, Math.ceil(audio.size / (1024 * 1024))),
      metadata: { model: transcription.model, bytes: audio.size }
    });

    if (metadata.source === "UPLOAD") {
      await recordBillableUsage({
        organizationId: session.user.organizationId,
        doctorId: session.user.id,
        consultationId: metadata.consultationId,
        feature: "audio_upload",
        units: 1,
        metadata: { bytes: audio.size }
      });
    }

    await writeAuditLog({
      action: "TRANSCRIPTION_GENERATED",
      organizationId: session.user.organizationId,
      doctorId: session.user.id,
      consultationId: metadata.consultationId,
      request,
      entityType: "Transcript",
      entityId: metadata.consultationId,
      metadata: {
        model: transcription.model,
        language: transcription.language,
        durationSeconds: metadata.durationSeconds
      }
    });

    return NextResponse.json({
      text: transcription.text,
      transcript_raw: transcription.text,
      language: transcription.language,
      duration_seconds: metadata.durationSeconds,
      speaker_segments: [],
      transcription_confidence: null,
      model: transcription.model
    });
  } catch (error) {
    const publicError = toPublicApiError(error, {
      fallbackMessage: friendlyErrors.transcription,
      invalidPayloadMessage: "Metadados da transcricao invalidos."
    });
    return NextResponse.json({ message: publicError.message }, { status: publicError.status });
  }
}

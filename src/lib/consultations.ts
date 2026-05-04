import "server-only";

import { AI_REVIEW_NOTICE } from "@/lib/constants";
import { decryptStringArray, decryptText, encryptStringArray, encryptText } from "@/lib/encryption";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";

export function decryptConsultation(consultation: {
  id: string;
    patientName: string | null;
    patientAge: string | null;
    patientSex?: string;
    chiefComplaint?: string | null;
    originalTranscript?: string | null;
    recordingDurationSeconds?: number;
    transcript: string;
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  uncertainties: unknown;
  missingInformation: unknown;
  suggestedQuestions?: unknown;
  missingDataChecklist?: unknown;
  aiNotice: string;
  specialty?: string;
  patientConsent?: { acceptedAt: Date } | null;
  consent?: { accepted: boolean; acceptedAt: Date } | null;
}) {
  const acceptedConsent = consultation.consent?.accepted
    ? consultation.consent
    : consultation.patientConsent
      ? { accepted: true, acceptedAt: consultation.patientConsent.acceptedAt }
      : null;

  return {
    id: consultation.id,
    specialty: consultation.specialty || "clinica_medica",
    patientName: decryptText(consultation.patientName),
    patientAge: decryptText(consultation.patientAge),
    patientSex: consultation.patientSex || "NOT_INFORMED",
    chiefComplaint: decryptText(consultation.chiefComplaint),
    originalTranscript: decryptText(consultation.originalTranscript),
    recordingDurationSeconds: consultation.recordingDurationSeconds ?? 0,
    transcript: decryptText(consultation.transcript),
    subjective: decryptText(consultation.subjective),
    objective: decryptText(consultation.objective),
    assessment: decryptText(consultation.assessment),
    plan: decryptText(consultation.plan),
    uncertainties: decryptStringArray(consultation.uncertainties),
    missingInformation: decryptStringArray(consultation.missingInformation),
    suggestedQuestions: decryptStringArray(consultation.suggestedQuestions),
    missingDataChecklist: decryptStringArray(consultation.missingDataChecklist),
    aiNotice: consultation.aiNotice || AI_REVIEW_NOTICE,
    consentAccepted: Boolean(acceptedConsent?.accepted),
    consentAcceptedAt: acceptedConsent?.acceptedAt.toISOString() || ""
  };
}

export function encryptedConsultationData(payload: {
  patientName?: string;
  patientAge?: string;
  chiefComplaint?: string;
  transcript: string;
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  uncertainties: string[];
  missingInformation: string[];
  suggestedQuestions?: string[];
  missingDataChecklist?: string[];
}) {
  return {
    patientName: encryptText(payload.patientName?.trim() || null),
    patientAge: encryptText(payload.patientAge?.trim() || null),
    chiefComplaint: encryptText(payload.chiefComplaint?.trim() || null),
    transcript: encryptText(payload.transcript) ?? "",
    subjective: encryptText(payload.subjective) ?? "",
    objective: encryptText(payload.objective) ?? "",
    assessment: encryptText(payload.assessment) ?? "",
    plan: encryptText(payload.plan) ?? "",
    uncertainties: encryptStringArray(payload.uncertainties),
    missingInformation: encryptStringArray(payload.missingInformation),
    suggestedQuestions: encryptStringArray(payload.suggestedQuestions ?? ["nao informado"]),
    missingDataChecklist: encryptStringArray(payload.missingDataChecklist ?? ["nao informado"])
  };
}

export async function applyTranscriptRetention(doctorId: string, organizationId: string) {
  const expired = await prisma.consultation.findMany({
    where: {
      organizationId,
      doctorId,
      deletedAt: null,
      transcriptRetentionUntil: {
        lte: new Date()
      }
    },
    select: {
      id: true
    }
  });

  if (!expired.length) {
    return 0;
  }

  for (const consultation of expired) {
    await prisma.consultation.update({
      where: { id: consultation.id },
      data: {
        transcript: encryptText("nao informado") ?? "nao informado",
        transcriptRetentionUntil: null
      }
    });

    await writeAuditLog({
      action: "RETENTION_APPLIED",
      organizationId,
      doctorId,
      consultationId: consultation.id,
      metadata: { field: "transcript" }
    });
  }

  return expired.length;
}

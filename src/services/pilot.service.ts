import "server-only";

import { clinicalTemplates, type ClinicalSpecialtyId } from "@/lib/clinical-templates";
import { PRODUCT_NAME } from "@/lib/constants";
import { decryptText } from "@/lib/encryption";
import { prisma } from "@/lib/prisma";

const SAVED_MINUTES_PER_REVIEWED_CONSULTATION = 8;

function average(values: number[]) {
  const validValues = values.filter((value) => Number.isFinite(value));

  if (!validValues.length) return 0;

  return validValues.reduce((sum, value) => sum + value, 0) / validValues.length;
}

function topValues(values: string[], limit = 5) {
  const counts = new Map<string, number>();

  for (const rawValue of values) {
    const value = rawValue.trim();
    if (!value) continue;
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }

  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([label, count]) => ({ label, count }));
}

function specialtyLabel(value: string) {
  return clinicalTemplates[value as ClinicalSpecialtyId]?.label ?? value;
}

export function formatPercent(value: number) {
  return `${Math.round(value * 100)}%`;
}

export function formatDuration(seconds: number) {
  if (!seconds) return "0s";

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.round(seconds % 60);

  if (!minutes) return `${remainingSeconds}s`;
  if (!remainingSeconds) return `${minutes}min`;

  return `${minutes}min ${remainingSeconds}s`;
}

export async function getPilotMetrics(organizationId: string) {
  const [onboardings, consultations] = await Promise.all([
    prisma.pilotOnboarding.findMany({
      where: { organizationId },
      include: {
        doctor: {
          select: {
            id: true,
            name: true,
            email: true
          }
        }
      },
      orderBy: { updatedAt: "desc" }
    }),
    prisma.consultation.findMany({
      where: {
        organizationId,
        deletedAt: null
      },
      select: {
        id: true,
        doctorId: true,
        createdAt: true,
        reviewedAt: true,
        exportedAt: true,
        status: true,
        specialty: true,
        chiefComplaint: true,
        recordingDurationSeconds: true,
        doctor: {
          select: {
            name: true,
            email: true
          }
        },
        feedback: true,
        auditLogs: {
          where: { action: "NOTE_GENERATED" },
          orderBy: { createdAt: "asc" },
          take: 1,
          select: {
            createdAt: true
          }
        }
      },
      orderBy: { createdAt: "desc" }
    })
  ]);

  const activeDoctorIds = new Set(consultations.map((consultation) => consultation.doctorId));
  const feedbacks = consultations
    .map((consultation) => consultation.feedback)
    .filter((feedback): feedback is NonNullable<typeof feedback> => Boolean(feedback));
  const reviewedConsultations = consultations.filter(
    (consultation) =>
      Boolean(consultation.reviewedAt) || ["REVIEWED", "EXPORTED"].includes(consultation.status)
  );
  const exportedConsultations = consultations.filter(
    (consultation) => Boolean(consultation.exportedAt) || consultation.status === "EXPORTED"
  );
  const noteGenerationSeconds = consultations
    .map((consultation) => {
      const generatedAt = consultation.auditLogs[0]?.createdAt;
      if (!generatedAt) return null;

      return (generatedAt.getTime() - consultation.createdAt.getTime()) / 1000;
    })
    .filter((value): value is number => typeof value === "number" && value >= 0);
  const perceivedErrors = feedbacks.filter(
    (feedback) => feedback.hadHallucination || !feedback.soapFaithful
  );
  const criticalFeedbacks = consultations
    .filter(
      (consultation) =>
        consultation.feedback &&
        (consultation.feedback.hadHallucination ||
          !consultation.feedback.soapFaithful ||
          consultation.feedback.usefulnessScore <= 6)
    )
    .slice(0, 10)
    .map((consultation) => ({
      consultationId: consultation.id,
      doctorName: consultation.doctor.name,
      score: consultation.feedback?.usefulnessScore ?? 0,
      hadHallucination: consultation.feedback?.hadHallucination ?? false,
      soapFaithful: consultation.feedback?.soapFaithful ?? true,
      missingFields: consultation.feedback?.missingFields ?? "",
      comments: consultation.feedback?.comments ?? ""
    }));

  const totalConsultations = consultations.length;
  const feedbackCount = feedbacks.length;
  const averageUtilityScore = average(feedbacks.map((feedback) => feedback.usefulnessScore));
  const perceivedErrorRate = feedbackCount ? perceivedErrors.length / feedbackCount : 0;
  const reviewRate = totalConsultations ? reviewedConsultations.length / totalConsultations : 0;
  const exportRate = totalConsultations ? exportedConsultations.length / totalConsultations : 0;
  const estimatedSavedMinutes =
    reviewedConsultations.length * SAVED_MINUTES_PER_REVIEWED_CONSULTATION;
  const topComplaints = topValues(
    consultations.map((consultation) => decryptText(consultation.chiefComplaint) || "")
  );
  const topSpecialties = topValues([
    ...onboardings.map((onboarding) => onboarding.specialty),
    ...consultations.map((consultation) => specialtyLabel(consultation.specialty))
  ]);
  const documentationPains = topValues(onboardings.map((onboarding) => onboarding.documentationPain));
  const doctorSuggestions = feedbacks
    .map((feedback) => feedback.comments?.trim())
    .filter((comment): comment is string => Boolean(comment));
  const perceivedClinicalFailures = criticalFeedbacks.map((feedback) => {
    if (feedback.hadHallucination) return "Invencao de informacao percebida";
    if (!feedback.soapFaithful) return "Nota SOAP nao fiel ao relato";
    return "Baixa utilidade percebida";
  });
  const decision =
    totalConsultations < 10 || feedbackCount < 5
      ? "ajustar"
      : perceivedErrorRate >= 0.25 || averageUtilityScore < 6
        ? "pivotar"
        : perceivedErrorRate >= 0.1 || averageUtilityScore < 8
          ? "ajustar"
          : "continuar";

  return {
    activeDoctorsCount: activeDoctorIds.size,
    invitedDoctorsCount: onboardings.length,
    totalConsultations,
    reviewedConsultationsCount: reviewedConsultations.length,
    exportedConsultationsCount: exportedConsultations.length,
    reviewRate,
    exportRate,
    averageRecordingSeconds: average(
      consultations.map((consultation) => consultation.recordingDurationSeconds).filter(Boolean)
    ),
    averageNoteGenerationSeconds: average(noteGenerationSeconds),
    averageUtilityScore,
    perceivedErrorCount: perceivedErrors.length,
    perceivedErrorRate,
    feedbackCount,
    criticalFeedbacks,
    totalUsage: {
      consultations: totalConsultations,
      doctorsWithOnboarding: onboardings.length,
      feedbacks: feedbackCount
    },
    estimatedSavedMinutes,
    topComplaints,
    topSpecialties,
    documentationPains,
    perceivedClinicalFailures: topValues(perceivedClinicalFailures),
    doctorSuggestions: doctorSuggestions.slice(0, 20),
    decision
  };
}

export type PilotMetrics = Awaited<ReturnType<typeof getPilotMetrics>>;

function listLines(items: Array<{ label: string; count: number }>, fallback: string) {
  if (!items.length) return `- ${fallback}`;

  return items.map((item) => `- ${item.label}: ${item.count}`).join("\n");
}

export function buildPilotReport(metrics: PilotMetrics) {
  const score = metrics.feedbackCount ? metrics.averageUtilityScore.toFixed(1) : "sem feedback";

  return [
    `# Relatorio do piloto ${PRODUCT_NAME}`,
    "",
    "## Uso total",
    `- Medicos com onboarding: ${metrics.totalUsage.doctorsWithOnboarding}`,
    `- Medicos ativos: ${metrics.activeDoctorsCount}`,
    `- Consultas geradas: ${metrics.totalUsage.consultations}`,
    `- Feedbacks coletados: ${metrics.totalUsage.feedbacks}`,
    "",
    "## Economia de tempo estimada",
    `- ${metrics.estimatedSavedMinutes} minutos estimados`,
    "- Premissa: 8 minutos economizados por consulta revisada.",
    "",
    "## Principais queixas",
    listLines(metrics.topComplaints, "sem queixa registrada"),
    "",
    "## Principais especialidades",
    listLines(metrics.topSpecialties, "sem especialidade registrada"),
    "",
    "## Falhas clinicas percebidas",
    `- Incidencia de erro percebido: ${formatPercent(metrics.perceivedErrorRate)}`,
    listLines(metrics.perceivedClinicalFailures, "sem falha clinica percebida"),
    "",
    "## Principais dores de documentacao",
    listLines(metrics.documentationPains, "sem dor registrada"),
    "",
    "## Sugestoes dos medicos",
    metrics.doctorSuggestions.length
      ? metrics.doctorSuggestions.map((suggestion) => `- ${suggestion}`).join("\n")
      : "- sem sugestoes registradas",
    "",
    "## Indicadores",
    `- Taxa de revisao: ${formatPercent(metrics.reviewRate)}`,
    `- Taxa de exportacao: ${formatPercent(metrics.exportRate)}`,
    `- Tempo medio de gravacao: ${formatDuration(metrics.averageRecordingSeconds)}`,
    `- Tempo medio ate nota: ${formatDuration(metrics.averageNoteGenerationSeconds)}`,
    `- Nota media de utilidade: ${score}`,
    "",
    "## Decisao",
    `- ${metrics.decision}`
  ].join("\n");
}

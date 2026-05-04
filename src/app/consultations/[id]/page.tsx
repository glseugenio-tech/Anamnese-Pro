import { notFound } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { AuditTimeline } from "@/components/AuditTimeline";
import { ConsultationWorkspace } from "@/components/ConsultationWorkspace";
import { MissingDataChecklist } from "@/components/MissingDataChecklist";
import { PatientSummaryCard } from "@/components/PatientSummaryCard";
import { PilotFeedbackForm } from "@/components/PilotFeedbackForm";
import { RedFlagAlert } from "@/components/RedFlagAlert";
import { StructuredDataPanel } from "@/components/structured/StructuredDataPanel";
import { scopedConsultationWhere } from "@/lib/authorization";
import { clinicalTemplates, type ClinicalSpecialtyId } from "@/lib/clinical-templates";
import { decryptConsultation } from "@/lib/consultations";
import { decryptText } from "@/lib/encryption";
import { isPilotMode, requirePilotOnboarding } from "@/lib/pilot";
import { prisma } from "@/lib/prisma";
import { requireDoctorSession } from "@/lib/session";
import { getOrganizationBillingStatus } from "@/services/billing.service";

type ConsultationPageProps = {
  params: Promise<{
    id: string;
  }>;
};

const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short"
});

const auditActionLabels: Record<string, string> = {
  LOGIN: "Login",
  LOGOUT: "Logout",
  PATIENT_CREATED: "Paciente criado",
  CONSULTATION_CREATED: "Consulta criada",
  CONSENT_RECORDED: "Consentimento registrado",
  CONSENT_ACCEPTED: "Consentimento aceito",
  CONSENT_DECLINED: "Consentimento recusado",
  RECORDING_STARTED: "Início da gravação",
  RECORDING_FINISHED: "Fim da gravação",
  AUDIO_UPLOADED: "Upload de áudio",
  AUDIO_DELETED: "Áudio excluído",
  TRANSCRIPTION_GENERATED: "Transcrição gerada",
  NOTE_GENERATED: "Nota gerada",
  NOTE_EDITED: "Nota editada",
  NOTE_REVIEWED: "Nota revisada",
  CONSULTATION_EXPORTED: "Exportação",
  CONSULTATION_SOFT_DELETED: "Exclusão lógica",
  CONSULTATION_HARD_DELETED: "Exclusão permanente",
  BILLING_CHECKOUT_STARTED: "Checkout iniciado",
  BILLING_CHECKOUT_COMPLETED: "Checkout concluído",
  BILLING_PORTAL_OPENED: "Portal de cobrança",
  BILLING_SUBSCRIPTION_CREATED: "Assinatura criada",
  BILLING_SUBSCRIPTION_UPDATED: "Assinatura atualizada",
  BILLING_SUBSCRIPTION_DELETED: "Assinatura cancelada",
  BILLING_PAYMENT_FAILED: "Pagamento falhou",
  BILLING_PAYMENT_PAID: "Pagamento confirmado",
  BILLING_USAGE_LIMIT_BLOCKED: "Limite de uso bloqueou ação",
  BILLING_USAGE_RECORDED: "Uso registrado",
  EXPORT_TXT: "Exportação TXT",
  EXPORT_PDF: "Exportação PDF",
  EXPORT_JSON: "Exportação JSON",
  EXPORT_COPY_TEXT: "Texto estruturado copiado",
  ESUS_PREVIEW_GENERATED: "Preview e-SUS",
  FHIR_PREVIEW_GENERATED: "Preview FHIR",
  STRUCTURED_DATA_GENERATED: "Dados estruturados gerados",
  STRUCTURED_DATA_REGENERATED: "Dados estruturados regerados",
  STRUCTURED_DATA_EDITED: "Dados estruturados editados",
  STRUCTURED_DATA_REVIEWED: "Dados estruturados revisados",
  COPY_TO_CLIPBOARD: "Cópia para área de transferência",
  PILOT_ONBOARDING_COMPLETED: "Onboarding do piloto",
  PILOT_FEEDBACK_SUBMITTED: "Feedback do piloto",
  PILOT_REPORT_GENERATED: "Relatorio do piloto"
};

function parseEncryptedJson<T>(value: string | null | undefined, fallback: T): T {
  const decrypted = decryptText(value);

  if (!decrypted) return fallback;

  try {
    return JSON.parse(decrypted) as T;
  } catch {
    return fallback;
  }
}

function formatDuration(seconds: number) {
  if (!seconds) return "0 min";

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  if (!minutes) return `${remainingSeconds}s`;
  if (!remainingSeconds) return `${minutes}min`;

  return `${minutes}min ${remainingSeconds}s`;
}

export default async function ConsultationPage({ params }: ConsultationPageProps) {
  const session = await requireDoctorSession();
  await requirePilotOnboarding(session);
  const { id } = await params;
  const pilotMode = isPilotMode();
  const billing = await getOrganizationBillingStatus(session.user.organizationId);
  const historyCutoff = billing.entitlements.fullHistory
    ? null
    : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const consultation = await prisma.consultation.findFirst({
    where: scopedConsultationWhere(session, {
      id,
      ...(historyCutoff ? { createdAt: { gte: historyCutoff } } : {})
    }),
    include: {
      consent: {
        select: {
          accepted: true,
          acceptedAt: true
        }
      },
      patientConsent: {
        select: {
          acceptedAt: true
        }
      },
      clinicalPipelineRun: true
    }
  });

  if (!consultation) {
    notFound();
  }

  const [auditLogs, exportLogs, feedback] = await Promise.all([
    prisma.auditLog.findMany({
      where: {
        consultationId: id,
        organizationId: session.user.organizationId,
        ...(session.user.role === "DOCTOR" ? { doctorId: session.user.id } : {})
      },
      orderBy: { createdAt: "desc" },
      take: 30
    }),
    prisma.auditLog.findMany({
      where: {
        consultationId: id,
        organizationId: session.user.organizationId,
        action: "CONSULTATION_EXPORTED",
        ...(session.user.role === "DOCTOR" ? { doctorId: session.user.id } : {})
      },
      orderBy: { createdAt: "desc" },
      take: 8
    }),
    pilotMode
      ? prisma.consultationFeedback.findUnique({
          where: { consultationId: id }
        })
      : Promise.resolve(null)
  ]);

  const decrypted = decryptConsultation(consultation);
  const specialtyLabel =
    clinicalTemplates[decrypted.specialty as ClinicalSpecialtyId]?.label ?? "Clínica médica";
  const pipeline = consultation.clinicalPipelineRun;
  const entities = parseEncryptedJson<{
    red_flags?: Array<{ value?: string; missing?: boolean; source_quote?: string }>;
  }>(pipeline?.clinicalEntities, {});
  const gaps = parseEncryptedJson<{ lacunas?: Array<{ dado_faltante?: string; prioridade?: string; pergunta_sugerida?: string }> }>(
    pipeline?.gaps,
    { lacunas: [] }
  );
  const complementaryQuestions = parseEncryptedJson<{
    alta?: string[];
    média?: string[];
    baixa?: string[];
  }>(pipeline?.complementaryQuestions, {});
  const redFlags =
    entities.red_flags
      ?.filter((flag) => !flag.missing && flag.value && flag.value !== "nao informado")
      .map((flag) => `${flag.value}${flag.source_quote ? ` (${flag.source_quote})` : ""}`) ?? [];
  const displayEntities = {
    ...entities,
    red_flags: redFlags.length ? "[hidden_by_documental_mode]" : []
  };
  const missingData = gaps.lacunas?.length
    ? gaps.lacunas.map((gap) =>
        [gap.prioridade ? `${gap.prioridade}:` : null, gap.dado_faltante, gap.pergunta_sugerida]
          .filter(Boolean)
          .join(" ")
      )
    : decrypted.missingDataChecklist;
  const suggestedQuestions = [
    ...(complementaryQuestions.alta ?? []),
    ...(complementaryQuestions.média ?? []),
    ...(complementaryQuestions.baixa ?? [])
  ];

  return (
    <main className="app-page">
      <AppHeader userName={session.user.name ?? "Médico"} userRole={session.user.role} />

      <section className="dashboard-hero">
        <div>
          <p className="eyebrow">Detalhes da consulta</p>
          <h1>{decrypted.patientName || "Paciente não informado"}</h1>
          <p className="muted">
            Revise dados clínicos, transcrição, nota SOAP, lacunas, perguntas e histórico de
            auditoria.
          </p>
        </div>
      </section>

      <section className="details-overview-grid">
        <PatientSummaryCard
          chiefComplaint={decrypted.chiefComplaint}
          consentAccepted={decrypted.consentAccepted}
          consentAcceptedAt={
            decrypted.consentAcceptedAt
              ? dateFormatter.format(new Date(decrypted.consentAcceptedAt))
              : ""
          }
          patientAge={decrypted.patientAge}
          patientName={decrypted.patientName}
          patientSex={decrypted.patientSex}
          recordingDuration={formatDuration(consultation.recordingDurationSeconds)}
          specialty={specialtyLabel}
        />
        <MissingDataChecklist items={missingData} />
      </section>

      <RedFlagAlert redFlags={redFlags} />

      <section className="details-overview-grid">
        <article className="editor-panel">
          <div className="section-heading">
            <h2>Entidades clínicas</h2>
            <span className="review-chip">{pipeline ? "pipeline IA" : "não gerado"}</span>
          </div>
          {pipeline ? (
            <pre className="pipeline-json">{JSON.stringify(displayEntities, null, 2)}</pre>
          ) : (
            <p className="muted">Gere a nota SOAP para registrar entidades clínicas estruturadas.</p>
          )}
        </article>
        <MissingDataChecklist
          title="Perguntas sugeridas"
          items={suggestedQuestions.length ? suggestedQuestions : decrypted.suggestedQuestions}
        />
      </section>

      <section className="details-overview-grid">
        <AuditTimeline
          items={auditLogs.map((log) => ({
            id: log.id,
            action: log.action,
            label: auditActionLabels[log.action] ?? log.action,
            createdAt: dateFormatter.format(log.createdAt),
            metadata: log.metadata && typeof log.metadata === "object" ? (log.metadata as Record<string, unknown>) : null
          }))}
        />
        <AuditTimeline
          items={exportLogs.map((log) => ({
            id: log.id,
            action: log.action,
            label: auditActionLabels[log.action] ?? log.action,
            createdAt: dateFormatter.format(log.createdAt),
            metadata: log.metadata && typeof log.metadata === "object" ? (log.metadata as Record<string, unknown>) : null
          }))}
        />
      </section>

      <ConsultationWorkspace billing={billing} initialConsultation={decrypted} />

      <StructuredDataPanel consultationId={id} />

      {pilotMode ? (
        <PilotFeedbackForm
          consultationId={id}
          initialFeedback={
            feedback
              ? {
                  transcriptionUseful: feedback.transcriptionUseful,
                  soapFaithful: feedback.soapFaithful,
                  hadHallucination: feedback.hadHallucination,
                  savedTime: feedback.savedTime,
                  missingFields: feedback.missingFields ?? "",
                  technicalLanguageAdequate: feedback.technicalLanguageAdequate,
                  usefulnessScore: feedback.usefulnessScore,
                  comments: feedback.comments ?? ""
                }
              : null
          }
        />
      ) : null}
    </main>
  );
}

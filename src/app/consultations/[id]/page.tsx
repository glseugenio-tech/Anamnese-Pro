import { notFound } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { AuditTimeline } from "@/components/AuditTimeline";
import { PatientSummaryCard } from "@/components/PatientSummaryCard";
import { PilotFeedbackForm } from "@/components/PilotFeedbackForm";
import { StructuredDataPanel } from "@/components/structured/StructuredDataPanel";
import { scopedConsultationWhere } from "@/lib/authorization";
import { decryptConsultation } from "@/lib/consultations";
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
  RECORDING_STARTED: "Inicio da gravacao",
  RECORDING_FINISHED: "Fim da gravacao",
  AUDIO_UPLOADED: "Upload de audio",
  AUDIO_DELETED: "Audio excluido",
  TRANSCRIPTION_GENERATED: "Transcricao gerada",
  NOTE_GENERATED: "Registro gerado",
  NOTE_EDITED: "Registro editado",
  NOTE_REVIEWED: "Registro revisado",
  CONSULTATION_EXPORTED: "Exportacao",
  CONSULTATION_SOFT_DELETED: "Exclusao logica",
  CONSULTATION_HARD_DELETED: "Exclusao permanente",
  BILLING_CHECKOUT_STARTED: "Checkout iniciado",
  BILLING_CHECKOUT_COMPLETED: "Checkout concluido",
  BILLING_PORTAL_OPENED: "Portal de cobranca",
  BILLING_SUBSCRIPTION_CREATED: "Assinatura criada",
  BILLING_SUBSCRIPTION_UPDATED: "Assinatura atualizada",
  BILLING_SUBSCRIPTION_DELETED: "Assinatura cancelada",
  BILLING_PAYMENT_FAILED: "Pagamento falhou",
  BILLING_PAYMENT_PAID: "Pagamento confirmado",
  BILLING_USAGE_LIMIT_BLOCKED: "Limite de uso bloqueou acao",
  BILLING_USAGE_RECORDED: "Uso registrado",
  EXPORT_TXT: "Exportacao TXT",
  EXPORT_PDF: "Exportacao PDF",
  EXPORT_JSON: "Exportacao JSON",
  EXPORT_COPY_TEXT: "Texto estruturado copiado",
  ESUS_PREVIEW_GENERATED: "Preview e-SUS",
  FHIR_PREVIEW_GENERATED: "Preview FHIR",
  STRUCTURED_DATA_GENERATED: "Dados estruturados gerados",
  STRUCTURED_DATA_REGENERATED: "Dados estruturados regerados",
  STRUCTURED_DATA_EDITED: "Dados estruturados editados",
  STRUCTURED_DATA_REVIEWED: "Dados estruturados revisados",
  COPY_TO_CLIPBOARD: "Copia para area de transferencia",
  PILOT_ONBOARDING_COMPLETED: "Onboarding do piloto",
  PILOT_FEEDBACK_SUBMITTED: "Feedback do piloto",
  PILOT_REPORT_GENERATED: "Relatorio do piloto"
};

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
      }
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
  const specialtyLabel = decrypted.specialty || "nao informado";

  return (
    <main className="app-page">
      <AppHeader userName={session.user.name ?? "Medico"} userRole={session.user.role} />

      <section className="dashboard-hero">
        <div>
          <p className="eyebrow">Detalhes da consulta</p>
          <h1>{decrypted.patientName || "Paciente nao informado"}</h1>
          <p className="muted">
            Consulte metadados, consentimento, auditoria e documentacao estruturada segura.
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
        <article className="editor-panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Modo piloto documental</p>
              <h2>Dados estruturados seguros</h2>
            </div>
            <span className="review-chip">safe display</span>
          </div>
          <p className="muted">
            O conteudo documental revisavel e exibido somente pela camada estruturada, com
            verificacao de seguranca antes de chegar a tela.
          </p>
        </article>
      </section>

      <StructuredDataPanel consultationId={id} />

      <section className="details-overview-grid">
        <AuditTimeline
          items={auditLogs.map((log) => ({
            id: log.id,
            action: log.action,
            label: auditActionLabels[log.action] ?? log.action,
            createdAt: dateFormatter.format(log.createdAt),
            metadata:
              log.metadata && typeof log.metadata === "object"
                ? (log.metadata as Record<string, unknown>)
                : null
          }))}
        />
        <AuditTimeline
          items={exportLogs.map((log) => ({
            id: log.id,
            action: log.action,
            label: auditActionLabels[log.action] ?? log.action,
            createdAt: dateFormatter.format(log.createdAt),
            metadata:
              log.metadata && typeof log.metadata === "object"
                ? (log.metadata as Record<string, unknown>)
                : null
          }))}
        />
      </section>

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

import { ShieldCheck } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { PrivacySettingsForm } from "@/components/PrivacySettingsForm";
import { requirePilotOnboarding } from "@/lib/pilot";
import { getOrCreatePrivacySettings, PRIVACY_NOTICE_LINES } from "@/lib/privacy";
import { requireDoctorSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";

const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short"
});

const actionLabels: Record<string, string> = {
  LOGIN: "Login",
  LOGIN_FAILED: "Tentativa de login",
  RECORDING_STARTED: "Início da gravação",
  RECORDING_FINISHED: "Finalização da gravação",
  NOTE_GENERATED: "Geração da nota",
  NOTE_EDITED: "Edição da nota",
  CONSULTATION_EXPORTED: "Exportação",
  CONSULTATION_DELETED: "Exclusão",
  CONSULTATION_SOFT_DELETED: "Exclusão lógica",
  CONSULTATION_HARD_DELETED: "Exclusão permanente",
  AUDIO_DELETED: "Exclusão de áudio",
  AUDIO_UPLOADED: "Upload de áudio",
  TRANSCRIPTION_GENERATED: "Transcrição gerada",
  PATIENT_CREATED: "Paciente criado",
  CONSULTATION_CREATED: "Consulta criada",
  CONSENT_ACCEPTED: "Consentimento aceito",
  CONSENT_DECLINED: "Consentimento recusado",
  NOTE_REVIEWED: "Nota revisada",
  LOGOUT: "Logout",
  CONSENT_RECORDED: "Consentimento registrado",
  PRIVACY_SETTINGS_UPDATED: "Privacidade atualizada",
  RETENTION_APPLIED: "Retenção aplicada",
  PILOT_ONBOARDING_COMPLETED: "Onboarding do piloto",
  PILOT_FEEDBACK_SUBMITTED: "Feedback do piloto",
  PILOT_REPORT_GENERATED: "Relatorio do piloto"
};

export default async function PrivacySettingsPage() {
  const session = await requireDoctorSession();
  await requirePilotOnboarding(session);
  const [settings, auditLogs] = await Promise.all([
    getOrCreatePrivacySettings(session.user.id, session.user.organizationId),
    prisma.auditLog.findMany({
      where: {
        organizationId: session.user.organizationId,
        ...(session.user.role === "DOCTOR" ? { doctorId: session.user.id } : {})
      },
      orderBy: { createdAt: "desc" },
      take: 12
    })
  ]);

  return (
    <main className="app-page">
      <AppHeader userName={session.user.name ?? "Médico"} userRole={session.user.role} />

      <section className="dashboard-hero">
        <div>
          <p className="eyebrow">Privacidade</p>
          <h1>Configurações LGPD</h1>
          <p className="muted">
            Ajuste retenção, acompanhe eventos auditados e mantenha o uso da IA
            dentro de revisão médica obrigatória.
          </p>
        </div>
        <span className="privacy-seal">
          <ShieldCheck aria-hidden size={18} />
          Dados clínicos criptografados
        </span>
      </section>

      <section className="settings-grid">
        <article className="editor-panel">
          <div className="section-heading">
            <h2>Retenção</h2>
          </div>
          <PrivacySettingsForm
            initialTranscriptRetentionDays={settings.transcriptRetentionDays}
            initialAudioRetentionDays={settings.audioRetentionDays}
            initialDeleteAudioAfterTranscription={settings.deleteAudioAfterTranscription}
          />
        </article>

        <article className="editor-panel">
          <div className="section-heading">
            <h2>Termos obrigatórios</h2>
          </div>
          <div className="policy-list">
            {PRIVACY_NOTICE_LINES.map((line) => (
              <p key={line}>{line}</p>
            ))}
            <p>
              A ferramenta é exclusivamente documental. Ela não realiza diagnóstico, não realiza hipótese diagnóstica,
              não realiza diagnóstico diferencial, não realiza prescrição, não realiza plano terapêutico, não realiza
              conduta, não realiza triagem, não realiza classificação de risco, não gera red flags, não realiza
              prognóstico, não recomenda exame e não realiza encaminhamento.
            </p>
            <p>
              A IA organiza informações relatadas e gera rascunhos documentais revisáveis. Qualquer
              decisão clínica deve ocorrer fora da ferramenta e permanece sob responsabilidade
              exclusiva do profissional.
            </p>
            <p>
              A exportação final depende de revisão profissional e dos controles de segurança do
              modo documental.
            </p>
            <p>Transcrições, registros e dados estruturados devem permanecer sob sigilo profissional.</p>
          </div>
        </article>
      </section>

      <section className="content-section">
        <div className="section-heading">
          <h2>Auditoria recente</h2>
          <span className="review-chip">{auditLogs.length} eventos</span>
        </div>

        {auditLogs.length === 0 ? (
          <p className="muted">Nenhum evento registrado ainda.</p>
        ) : (
          <div className="audit-list">
            {auditLogs.map((log) => (
              <div className="audit-row" key={log.id}>
                <strong>{actionLabels[log.action] ?? log.action}</strong>
                <span>{dateFormatter.format(log.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Download,
  Send,
  Star,
  Stethoscope,
  TimerReset,
  Users
} from "lucide-react";
import { redirect } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { MetricsCard } from "@/components/MetricsCard";
import { isPilotMode, requirePilotAdmin } from "@/lib/pilot";
import { requireDoctorSession } from "@/lib/session";
import { formatDuration, formatPercent, getPilotMetrics } from "@/services/pilot.service";

export default async function PilotAdminPage() {
  const session = await requireDoctorSession();

  if (!isPilotMode()) {
    redirect("/dashboard");
  }

  requirePilotAdmin(session);

  const metrics = await getPilotMetrics(session.user.organizationId);

  return (
    <main className="app-page">
      <AppHeader userName={session.user.name ?? "Admin"} userRole={session.user.role} />

      <section className="dashboard-hero">
        <div>
          <p className="eyebrow">Admin piloto</p>
          <h1>Metricas do piloto medico</h1>
          <p className="muted">
            Acompanhe adocao, revisao, exportacao, qualidade percebida e eventos reportados.
          </p>
        </div>
        <div className="dashboard-hero-actions">
          <Link className="primary-action" href="/api/admin/pilot/report">
            <Download aria-hidden size={18} />
            Gerar relatorio
          </Link>
        </div>
      </section>

      <section className="dashboard-metrics expanded" aria-label="Metricas do piloto">
        <MetricsCard
          icon={<Users aria-hidden size={20} />}
          label="medicos ativos"
          value={metrics.activeDoctorsCount}
          helper={`${metrics.invitedDoctorsCount} com onboarding`}
        />
        <MetricsCard
          icon={<Stethoscope aria-hidden size={20} />}
          label="consultas geradas"
          value={metrics.totalConsultations}
        />
        <MetricsCard
          icon={<CheckCircle2 aria-hidden size={20} />}
          label="taxa de revisao"
          value={formatPercent(metrics.reviewRate)}
        />
        <MetricsCard
          icon={<Send aria-hidden size={20} />}
          label="taxa de exportacao"
          value={formatPercent(metrics.exportRate)}
        />
        <MetricsCard
          icon={<Clock3 aria-hidden size={20} />}
          label="tempo medio de gravacao"
          value={formatDuration(metrics.averageRecordingSeconds)}
        />
        <MetricsCard
          icon={<TimerReset aria-hidden size={20} />}
          label="tempo medio ate nota"
          value={formatDuration(metrics.averageNoteGenerationSeconds)}
        />
        <MetricsCard
          icon={<Star aria-hidden size={20} />}
          label="nota media de utilidade"
          value={metrics.feedbackCount ? metrics.averageUtilityScore.toFixed(1) : "sem feedback"}
        />
        <MetricsCard
          icon={<AlertTriangle aria-hidden size={20} />}
          label="incidencia de erro percebido"
          value={formatPercent(metrics.perceivedErrorRate)}
          helper={`${metrics.perceivedErrorCount} feedback(s)`}
        />
      </section>

      <section className="details-overview-grid">
        <article className="editor-panel">
          <div className="section-heading">
            <h2>Principais queixas</h2>
          </div>
          <div className="pilot-list">
            {metrics.topComplaints.length ? (
              metrics.topComplaints.map((item) => (
                <p key={item.label}>
                  <strong>{item.label}</strong>
                  <span>{item.count}</span>
                </p>
              ))
            ) : (
              <p className="muted">Sem queixa registrada.</p>
            )}
          </div>
        </article>

        <article className="editor-panel">
          <div className="section-heading">
            <h2>Especialidades</h2>
          </div>
          <div className="pilot-list">
            {metrics.topSpecialties.length ? (
              metrics.topSpecialties.map((item) => (
                <p key={item.label}>
                  <strong>{item.label}</strong>
                  <span>{item.count}</span>
                </p>
              ))
            ) : (
              <p className="muted">Sem especialidade registrada.</p>
            )}
          </div>
        </article>
      </section>

      <section className="content-section">
        <div className="section-heading">
          <div>
            <h2>Feedbacks criticos</h2>
            <p className="muted">
              Pontuacao baixa, invencao percebida ou nota SOAP nao fiel ao relato.
            </p>
          </div>
          <span className="review-chip">{metrics.criticalFeedbacks.length}</span>
        </div>

        {metrics.criticalFeedbacks.length ? (
          <div className="pilot-table-wrap">
            <table className="pilot-table">
              <thead>
                <tr>
                  <th>Medico</th>
                  <th>Nota</th>
                  <th>Risco</th>
                  <th>Campos faltantes</th>
                  <th>Comentarios</th>
                </tr>
              </thead>
              <tbody>
                {metrics.criticalFeedbacks.map((feedback) => (
                  <tr key={feedback.consultationId}>
                    <td>{feedback.doctorName}</td>
                    <td>{feedback.score}/10</td>
                    <td>
                      {feedback.hadHallucination
                        ? "Invencao percebida"
                        : feedback.soapFaithful
                          ? "Baixa utilidade"
                          : "SOAP nao fiel"}
                    </td>
                    <td>{feedback.missingFields || "nao informado"}</td>
                    <td>{feedback.comments || "sem comentario"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">Nenhum feedback critico registrado.</p>
        )}
      </section>
    </main>
  );
}

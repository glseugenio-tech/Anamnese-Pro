import Link from "next/link";
import { CheckCircle2, CreditCard, XCircle } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { BillingActionButton } from "@/components/BillingActionButton";
import { MetricsCard } from "@/components/MetricsCard";
import { requirePilotOnboarding } from "@/lib/pilot";
import { requireDoctorSession } from "@/lib/session";
import { getOrganizationBillingStatus } from "@/services/billing.service";

const featureLabels: Array<[string, string, boolean]> = [
  ["txtExport", "Exportação TXT", true],
  ["pdfExport", "Exportação PDF", false],
  ["jsonExport", "Exportação JSON", false],
  ["advancedTemplates", "Templates por especialidade", false],
  ["fullHistory", "Histórico completo", false],
  ["audioUpload", "Upload de áudio", false],
  ["multiDoctor", "Múltiplos médicos", false],
  ["teamManagement", "Gestão de equipe", false],
  ["organizationAudit", "Auditoria por organização", false]
];

export default async function BillingPage() {
  const session = await requireDoctorSession();
  await requirePilotOnboarding(session);
  const billing = await getOrganizationBillingStatus(session.user.organizationId);
  const subscriptionStatus = billing.subscription?.status ?? "FREE";

  return (
    <main className="app-page">
      <AppHeader userName={session.user.name ?? "Médico"} userRole={session.user.role} />

      <section className="dashboard-hero">
        <div>
          <p className="eyebrow">Cobrança</p>
          <h1>Assinatura e uso</h1>
          <p className="muted">
            Consulte plano atual, uso mensal, limites e recursos liberados para a organização.
          </p>
        </div>
        <div className="dashboard-hero-actions">
          <Link className="ghost-action" href="/pricing">
            Ver planos
          </Link>
          {session.user.role !== "CLINIC_ADMIN" ? (
            <span className="doctor-chip">Administrador gerencia cobranca</span>
          ) : billing.plan.code === "FREE" ? (
            <Link className="primary-action" href="/pricing">
              Fazer upgrade
            </Link>
          ) : (
            <BillingActionButton action="portal">
              Gerenciar assinatura
            </BillingActionButton>
          )}
        </div>
      </section>

      <section className="dashboard-metrics expanded">
        <MetricsCard
          icon={<CreditCard aria-hidden size={20} />}
          label="plano atual"
          value={billing.plan.name}
        />
        <MetricsCard
          icon={<CheckCircle2 aria-hidden size={20} />}
          label="status da assinatura"
          value={subscriptionStatus}
        />
        <MetricsCard
          icon={<CreditCard aria-hidden size={20} />}
          label="consultas no mês"
          value={
            billing.usage.consultationLimit === null
              ? billing.usage.monthlyConsultations
              : `${billing.usage.monthlyConsultations}/${billing.usage.consultationLimit}`
          }
        />
      </section>

      <section className="details-overview-grid">
        <article className="editor-panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Plano</p>
              <h2>{billing.plan.name}</h2>
            </div>
            <span className="review-chip">{billing.plan.code}</span>
          </div>
          <p className="muted">{billing.plan.description}</p>
          {billing.plan.fairUsePolicy ? <p>{billing.plan.fairUsePolicy}</p> : null}
          {billing.subscription?.currentPeriodEnd ? (
            <p className="muted">
              Período atual termina em{" "}
              {new Date(billing.subscription.currentPeriodEnd).toLocaleDateString("pt-BR")}.
            </p>
          ) : null}
        </article>

        <article className="editor-panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Uso mensal</p>
              <h2>Consultas</h2>
            </div>
          </div>
          <div className="usage-meter">
            <span
              style={{
                width:
                  billing.usage.consultationLimit === null
                    ? "100%"
                    : `${Math.min(
                        100,
                        (billing.usage.monthlyConsultations / billing.usage.consultationLimit) *
                          100
                      )}%`
              }}
            />
          </div>
          <p className="muted">
            {billing.usage.consultationLimit === null
              ? "Consultas ilimitadas com política de uso justo."
              : `${billing.usage.remainingConsultations} consulta(s) restante(s) neste mês.`}
          </p>
        </article>
      </section>

      <section className="content-section">
        <div className="section-heading">
          <div>
            <h2>Recursos liberados</h2>
            <p className="muted">Validação aplicada no backend para recursos pagos.</p>
          </div>
        </div>
        <div className="feature-grid">
          {featureLabels.map(([key, label]) => {
            const enabled = Boolean(
              billing.entitlements[key as keyof typeof billing.entitlements]
            );

            return (
              <article className={enabled ? "feature-item enabled" : "feature-item"} key={key}>
                {enabled ? (
                  <CheckCircle2 aria-hidden size={18} />
                ) : (
                  <XCircle aria-hidden size={18} />
                )}
                <span>{label}</span>
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}

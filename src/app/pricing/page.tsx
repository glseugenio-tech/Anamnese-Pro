import Link from "next/link";
import { Activity } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { BillingPlanCard } from "@/components/BillingPlanCard";
import { getCurrentDoctorSession } from "@/lib/auth";
import { PLAN_DEFINITIONS } from "@/lib/billing/plans";
import { PRODUCT_NAME } from "@/lib/constants";
import { getOrganizationBillingStatus } from "@/services/billing.service";

export default async function PricingPage() {
  const session = await getCurrentDoctorSession();
  const billing = session
    ? await getOrganizationBillingStatus(session.user.organizationId)
    : null;

  return (
    <main className="app-page">
      {session ? (
        <AppHeader userName={session.user.name ?? "Médico"} userRole={session.user.role} />
      ) : (
        <header className="app-header">
          <Link href="/login" className="app-logo" aria-label="Ir para login">
            <span className="brand-mark compact">
              <Activity aria-hidden size={18} />
            </span>
            <span>{PRODUCT_NAME}</span>
          </Link>
          <div className="header-actions">
            <Link className="header-link" href="/login">
              Entrar
            </Link>
            <Link className="primary-action" href="/register">
              Criar conta
            </Link>
          </div>
        </header>
      )}

      <section className="dashboard-hero">
        <div>
          <p className="eyebrow">Planos SaaS</p>
          <h1>Escolha o plano do {PRODUCT_NAME}</h1>
          <p className="muted">
            A cobrança é feita pelo Stripe. O backend valida plano, assinatura e limites antes de
            liberar recursos sensíveis.
          </p>
        </div>
      </section>

      <section className="pricing-grid">
        {PLAN_DEFINITIONS.map((plan) => (
          <BillingPlanCard
            authenticated={Boolean(session)}
            canManageBilling={session?.user.role === "CLINIC_ADMIN"}
            currentPlanCode={billing?.plan.code}
            key={plan.code}
            plan={plan}
          />
        ))}
      </section>
    </main>
  );
}

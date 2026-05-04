import { CheckCircle2 } from "lucide-react";
import { BillingActionButton } from "@/components/BillingActionButton";
import { formatPlanPrice, type BillingPlanDefinition } from "@/lib/billing/plans";

type BillingPlanCardProps = {
  plan: BillingPlanDefinition;
  currentPlanCode?: string;
  authenticated?: boolean;
  canManageBilling?: boolean;
};

const planFeatures: Record<string, string[]> = {
  FREE: [
    "5 consultas por mês",
    "Exportação TXT",
    "Histórico clínico dos últimos 30 dias",
    "Sem PDF e sem upload de áudio"
  ],
  PRO: [
    "Consultas ilimitadas com uso justo",
    "Exportação PDF, TXT e JSON",
    "Templates por especialidade",
    "Histórico completo e upload de áudio"
  ],
  CLINIC: [
    "Múltiplos médicos",
    "Dashboard e auditoria por organização",
    "Gestão de equipe",
    "Templates compartilhados"
  ]
};

export function BillingPlanCard({
  plan,
  currentPlanCode,
  authenticated = true,
  canManageBilling = true
}: BillingPlanCardProps) {
  const isCurrent = currentPlanCode === plan.code;

  return (
    <article className={`pricing-card ${isCurrent ? "active" : ""}`}>
      <div>
        <p className="eyebrow">{isCurrent ? "Plano atual" : "Plano"}</p>
        <h2>{plan.name}</h2>
        <p className="muted">{plan.description}</p>
      </div>
      <div className="price-line">
        <strong>{formatPlanPrice(plan)}</strong>
        {plan.monthlyPriceCents > 0 ? <span>/mês</span> : null}
      </div>
      <ul className="billing-feature-list">
        {planFeatures[plan.code].map((feature) => (
          <li key={feature}>
            <CheckCircle2 aria-hidden size={16} />
            {feature}
          </li>
        ))}
      </ul>
      {plan.code === "FREE" ? (
        <span className="ghost-action disabled-action">Incluído</span>
      ) : authenticated && canManageBilling ? (
        <BillingActionButton
          action="checkout"
          className={isCurrent ? "ghost-action" : "primary-action"}
          planCode={plan.code}
        >
          {isCurrent ? "Alterar via Stripe" : "Escolher plano"}
        </BillingActionButton>
      ) : authenticated ? (
        <span className="ghost-action disabled-action">Administrador da organizacao</span>
      ) : (
        <a className="primary-action" href="/register">
          Começar
        </a>
      )}
    </article>
  );
}

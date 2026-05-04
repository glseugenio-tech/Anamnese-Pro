import Link from "next/link";
import { AlertTriangle, CreditCard } from "lucide-react";
import { BillingActionButton } from "@/components/BillingActionButton";

type BillingStatusCardProps = {
  planName: string;
  planCode: string;
  monthlyConsultations: number;
  consultationLimit: number | null;
  remainingConsultations: number | null;
  nearLimit: boolean;
  currentPeriodEnd?: string | null;
};

export function BillingStatusCard({
  planName,
  planCode,
  monthlyConsultations,
  consultationLimit,
  remainingConsultations,
  nearLimit,
  currentPeriodEnd
}: BillingStatusCardProps) {
  return (
    <article className={`billing-status-card ${nearLimit ? "warning" : ""}`}>
      <div className="section-heading">
        <div>
          <p className="eyebrow">Assinatura</p>
          <h2>{planName}</h2>
        </div>
        <CreditCard aria-hidden size={22} />
      </div>
      <div className="billing-usage-line">
        <strong>
          {monthlyConsultations}
          {consultationLimit === null ? "" : `/${consultationLimit}`}
        </strong>
        <span>consultas no mês</span>
      </div>
      {nearLimit ? (
        <p className="billing-warning">
          <AlertTriangle aria-hidden size={16} />
          Restam {remainingConsultations} consulta(s) no plano Free.
        </p>
      ) : null}
      {currentPeriodEnd ? (
        <p className="muted">Renovação: {new Date(currentPeriodEnd).toLocaleDateString("pt-BR")}</p>
      ) : null}
      <div className="billing-card-actions">
        <Link className="ghost-action" href="/billing">
          Ver cobrança
        </Link>
        {planCode === "FREE" ? (
          <Link className="primary-action" href="/pricing">
            Fazer upgrade
          </Link>
        ) : (
          <BillingActionButton action="portal" className="primary-action">
            Gerenciar assinatura
          </BillingActionButton>
        )}
      </div>
    </article>
  );
}

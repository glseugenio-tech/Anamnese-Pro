"use client";

type BillingErrorProps = {
  error: Error;
  reset: () => void;
};

export default function BillingError({ error, reset }: BillingErrorProps) {
  return (
    <main className="app-page">
      <section className="empty-state">
        <h1>Erro ao carregar cobrança</h1>
        <p>{error.message || "Não foi possível carregar assinatura e uso."}</p>
        <button className="primary-action" type="button" onClick={reset}>
          Tentar novamente
        </button>
      </section>
    </main>
  );
}

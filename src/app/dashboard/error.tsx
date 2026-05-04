"use client";

type DashboardErrorProps = {
  error: Error;
  reset: () => void;
};

export default function DashboardError({ error, reset }: DashboardErrorProps) {
  return (
    <main className="app-page">
      <section className="empty-state">
        <h1>Erro ao carregar dashboard</h1>
        <p>{error.message || "Não foi possível carregar os dados."}</p>
        <button className="primary-action" type="button" onClick={reset}>
          Tentar novamente
        </button>
      </section>
    </main>
  );
}

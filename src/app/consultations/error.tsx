"use client";

type ConsultationsErrorProps = {
  error: Error;
  reset: () => void;
};

export default function ConsultationsError({ error, reset }: ConsultationsErrorProps) {
  return (
    <main className="app-page">
      <section className="empty-state">
        <h1>Erro ao carregar consultas</h1>
        <p>{error.message || "Não foi possível carregar a lista de consultas."}</p>
        <button className="primary-action" type="button" onClick={reset}>
          Tentar novamente
        </button>
      </section>
    </main>
  );
}

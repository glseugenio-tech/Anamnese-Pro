"use client";

type ConsultationDetailsErrorProps = {
  error: Error;
  reset: () => void;
};

export default function ConsultationDetailsError({ error, reset }: ConsultationDetailsErrorProps) {
  return (
    <main className="app-page">
      <section className="empty-state">
        <h1>Erro ao carregar consulta</h1>
        <p>{error.message || "Não foi possível carregar os detalhes da consulta."}</p>
        <button className="primary-action" type="button" onClick={reset}>
          Tentar novamente
        </button>
      </section>
    </main>
  );
}

export default function ConsultationDetailsLoading() {
  return (
    <main className="app-page">
      <section className="dashboard-hero">
        <div>
          <p className="eyebrow">Detalhes da consulta</p>
          <h1>Carregando consulta</h1>
        </div>
      </section>
      <div className="loading-skeleton">
        <span />
        <span />
        <span />
        <span />
      </div>
    </main>
  );
}

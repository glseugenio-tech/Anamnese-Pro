export default function ConsultationsLoading() {
  return (
    <main className="app-page">
      <section className="dashboard-hero">
        <div>
          <p className="eyebrow">Consultas</p>
          <h1>Carregando consultas</h1>
        </div>
      </section>
      <div className="loading-skeleton">
        <span />
        <span />
        <span />
      </div>
    </main>
  );
}

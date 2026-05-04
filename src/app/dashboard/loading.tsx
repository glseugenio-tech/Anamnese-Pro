export default function DashboardLoading() {
  return (
    <main className="app-page">
      <section className="dashboard-hero">
        <div>
          <p className="eyebrow">Painel clínico</p>
          <h1>Carregando dashboard</h1>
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

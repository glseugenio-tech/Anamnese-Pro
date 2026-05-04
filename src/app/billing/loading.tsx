export default function BillingLoading() {
  return (
    <main className="app-page">
      <section className="dashboard-hero">
        <div>
          <p className="eyebrow">Cobrança</p>
          <h1>Carregando assinatura</h1>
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

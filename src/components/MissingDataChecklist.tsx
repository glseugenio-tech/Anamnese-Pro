type MissingDataChecklistProps = {
  title?: string;
  items: string[];
};

export function MissingDataChecklist({
  title = "Lacunas importantes",
  items
}: MissingDataChecklistProps) {
  const visibleItems = items.filter(Boolean);

  return (
    <article className="editor-panel missing-data-card">
      <div className="section-heading">
        <h2>{title}</h2>
        <span className="review-chip">{visibleItems.length}</span>
      </div>
      {visibleItems.length === 0 ? (
        <p className="muted">Nenhuma lacuna registrada.</p>
      ) : (
        <ul className="clinical-list">
          {visibleItems.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </article>
  );
}

type AuditTimelineItem = {
  id: string;
  action: string;
  label: string;
  createdAt: string;
  metadata?: Record<string, unknown> | null;
};

type AuditTimelineProps = {
  items: AuditTimelineItem[];
};

export function AuditTimeline({ items }: AuditTimelineProps) {
  return (
    <article className="editor-panel audit-timeline-panel">
      <div className="section-heading">
        <h2>Histórico de auditoria</h2>
        <span className="review-chip">{items.length}</span>
      </div>
      {items.length === 0 ? (
        <p className="muted">Nenhum evento registrado para esta consulta.</p>
      ) : (
        <ol className="audit-timeline">
          {items.map((item) => (
            <li key={item.id}>
              <div>
                <strong>{item.label}</strong>
                <span>{item.createdAt}</span>
              </div>
              {item.metadata ? (
                <pre>{JSON.stringify(item.metadata, null, 2)}</pre>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}

import type { ClinicalStructuredData } from "@/lib/clinical-structured/schemas/clinical-structured.schema";

type MissingDataChecklistProps = {
  items: ClinicalStructuredData["risk_and_safety"]["missing_data"];
};

export function MissingDataChecklist({ items }: MissingDataChecklistProps) {
  if (!items.length) {
    return <p className="muted">Nenhuma lacuna estruturada registrada.</p>;
  }

  return (
    <ul className="structured-checklist">
      {items.map((item) => (
        <li key={`${item.field}-${item.suggested_question}`}>
          <span className={`priority-dot ${item.priority}`} aria-hidden />
          <div>
            <p>{item.field}</p>
            <small>{item.why_it_matters}</small>
            <small>Pergunta sugerida: {item.suggested_question}</small>
          </div>
        </li>
      ))}
    </ul>
  );
}

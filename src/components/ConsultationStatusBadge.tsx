type ConsultationStatusBadgeProps = {
  status: string;
};

const statusLabels: Record<string, string> = {
  DRAFT: "Rascunho",
  TRANSCRIBED: "Transcrita",
  NOTE_GENERATED: "Nota gerada",
  REVIEWED: "Revisada",
  EXPORTED: "Exportada",
  SAVED: "Legado"
};

function normalizeStatusClass(status: string) {
  if (status === "DRAFT") return "draft";
  if (status === "TRANSCRIBED") return "transcribed";
  if (status === "NOTE_GENERATED") return "note_generated";
  if (status === "EXPORTED") return "exported";
  return "reviewed";
}

export function ConsultationStatusBadge({ status }: ConsultationStatusBadgeProps) {
  return (
    <span className={`status-badge ${normalizeStatusClass(status)}`}>
      {statusLabels[status] ?? status}
    </span>
  );
}

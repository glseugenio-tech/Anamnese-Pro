import type { Confidence } from "@/lib/clinical-structured/schemas/clinical-structured.schema";

type ConfidenceBadgeProps = {
  value: Confidence;
};

export function ConfidenceBadge({ value }: ConfidenceBadgeProps) {
  return <span className={`confidence-badge ${value === "baixa" ? "low" : value === "média" ? "medium" : "high"}`}>
    {value}
    {value === "baixa" ? " · revisar" : ""}
  </span>;
}

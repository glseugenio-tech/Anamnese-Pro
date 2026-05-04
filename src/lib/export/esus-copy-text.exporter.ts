import type { ClinicalStructuredData } from "@/lib/clinical-structured/schemas/clinical-structured.schema";

const DRAFT_NOTICE =
  "RASCUNHO GERADO POR IA — REVISÃO MÉDICA OBRIGATÓRIA antes de inserir no prontuário oficial.";

export function buildEsusCopyTextExport(structuredData: ClinicalStructuredData) {
  const text = structuredData.export_texts.copy_to_esus_text || structuredData.export_texts.txt_text;

  if (structuredData.review.reviewed_by_physician) {
    return text;
  }

  return [DRAFT_NOTICE, "", text].join("\n");
}

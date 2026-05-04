import type { ClinicalStructuredData } from "@/lib/clinical-structured/schemas/clinical-structured.schema";

export function getStructuredCopyTextForDisplay(data: ClinicalStructuredData) {
  return data.export_texts.copy_to_esus_text;
}

export function getChiefComplaintQuoteForDisplay(data: ClinicalStructuredData) {
  return data.consultation.chief_complaint.source_quote;
}

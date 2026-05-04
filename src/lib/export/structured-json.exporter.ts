import type { ClinicalStructuredData } from "@/lib/clinical-structured/schemas/clinical-structured.schema";

export function buildStructuredJsonExport(structuredData: ClinicalStructuredData) {
  return {
    format: "clinical_structured_v1",
    draft: !structuredData.review.reviewed_by_physician,
    generated_by: "Anamnese Pro",
    review_status: structuredData.review.reviewed_by_physician
      ? "physician_reviewed"
      : "physician_review_required",
    data: structuredData
  };
}

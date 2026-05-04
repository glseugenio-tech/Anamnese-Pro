export type ConsultationLifecycleStatus =
  | "DRAFT"
  | "SAVED"
  | "TRANSCRIBED"
  | "NOTE_GENERATED"
  | "REVIEWED"
  | "EXPORTED";

export type ConsultationStatusInput = {
  hasTranscript?: boolean;
  hasClinicalNote?: boolean;
  reviewedAt?: Date | string | null;
  exportedAt?: Date | string | null;
};

export function deriveConsultationStatus(
  input: ConsultationStatusInput
): ConsultationLifecycleStatus {
  if (input.exportedAt) return "EXPORTED";
  if (input.reviewedAt) return "REVIEWED";
  if (input.hasClinicalNote) return "NOTE_GENERATED";
  if (input.hasTranscript) return "TRANSCRIBED";

  return "DRAFT";
}

export function isPendingMedicalReview(status: ConsultationLifecycleStatus) {
  return status === "DRAFT" || status === "SAVED" || status === "TRANSCRIBED" || status === "NOTE_GENERATED";
}

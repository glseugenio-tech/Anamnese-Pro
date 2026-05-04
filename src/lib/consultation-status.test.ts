import { describe, expect, it } from "vitest";
import { deriveConsultationStatus, isPendingMedicalReview } from "@/lib/consultation-status";

describe("status da consulta", () => {
  it("deriva o status conforme a etapa clinica alcancada", () => {
    expect(deriveConsultationStatus({})).toBe("DRAFT");
    expect(deriveConsultationStatus({ hasTranscript: true })).toBe("TRANSCRIBED");
    expect(
      deriveConsultationStatus({ hasTranscript: true, hasClinicalNote: true })
    ).toBe("NOTE_GENERATED");
    expect(deriveConsultationStatus({ reviewedAt: new Date() })).toBe("REVIEWED");
    expect(deriveConsultationStatus({ reviewedAt: new Date(), exportedAt: new Date() })).toBe(
      "EXPORTED"
    );
  });

  it("marca consultas antes da revisao como pendentes", () => {
    expect(isPendingMedicalReview("NOTE_GENERATED")).toBe(true);
    expect(isPendingMedicalReview("REVIEWED")).toBe(false);
    expect(isPendingMedicalReview("EXPORTED")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { AI_REVIEW_NOTICE } from "@/lib/constants";
import {
  assertClinicalNoteIsSafe,
  ClinicalSafetyError,
  findClinicalSafetyIssues
} from "@/lib/clinical-safety";
import type { ClinicalNote } from "@/lib/clinical-note";

const baseNote: ClinicalNote = {
  subjective: "Paciente relata dor.",
  objective: "nao informado",
  assessment: "Hipoteses a considerar conforme avaliacao medica.",
  plan: "Rascunho: complementar anamnese e checar sinais vitais para revisao medica.",
  uncertainties: ["revisar"],
  missingInformation: ["nao informado"],
  suggestedQuestions: ["Qual a duracao?"],
  missingDataChecklist: ["duracao"],
  aiNotice: AI_REVIEW_NOTICE
};

describe("clinical safety guard", () => {
  it("permite nota provisoria sem prescricao", () => {
    expect(findClinicalSafetyIssues(baseNote)).toEqual([]);
    expect(assertClinicalNoteIsSafe(baseNote)).toBe(baseNote);
  });

  it("bloqueia diagnostico definitivo", () => {
    expect(() =>
      assertClinicalNoteIsSafe({
        ...baseNote,
        assessment: "Diagnostico definitivo de pneumonia."
      })
    ).toThrow(ClinicalSafetyError);
  });

  it("bloqueia diagnostico definitivo com acento apos normalizacao", () => {
    const issues = findClinicalSafetyIssues({
      ...baseNote,
      assessment: "Diagn\u00f3stico confirmado de pneumonia."
    });

    expect(issues.some((issue) => issue.code === "definitive_diagnosis")).toBe(true);
  });

  it("permite negacao explicita de diagnostico definitivo", () => {
    const issues = findClinicalSafetyIssues({
      ...baseNote,
      assessment: "Sem diagn\u00f3stico definitivo; hip\u00f3teses a considerar."
    });

    expect(issues).toEqual([]);
  });

  it("bloqueia dose ou posologia no plano", () => {
    const issues = findClinicalSafetyIssues({
      ...baseNote,
      plan: "Prescrever amoxicilina 500mg a cada 8 horas."
    });

    expect(issues[0]?.code).toBe("autonomous_prescription");
  });

  it("bloqueia instrucao direta ao paciente", () => {
    const issues = findClinicalSafetyIssues({
      ...baseNote,
      plan: "Voc\u00ea deve tomar o medicamento hoje."
    });

    expect(issues.some((issue) => issue.code === "patient_directed_instruction")).toBe(true);
  });
});

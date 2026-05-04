import { describe, expect, it } from "vitest";
import { AI_REVIEW_NOTICE, INFERENCE_REVIEW_NOTICE } from "@/lib/constants";
import { buildClinicalSystemPrompt, consultationPayloadSchema } from "@/lib/clinical-note";

describe("regras clinicas da nota", () => {
  it("mantem barreiras contra diagnostico, prescricao autonoma e inferencias nao rotuladas", () => {
    const prompt = buildClinicalSystemPrompt();

    expect(prompt).toContain("Nao gere diagnostico definitivo.");
    expect(prompt).toContain("Nao prescreva de forma autonoma.");
    expect(prompt).toContain(INFERENCE_REVIEW_NOTICE);
    expect(prompt).toContain(AI_REVIEW_NOTICE);
  });

  it("normaliza payload revisavel com especialidade padrao e aviso obrigatorio", () => {
    const parsed = consultationPayloadSchema.parse({
      transcript: "Paciente relata dor ha dois dias.",
      subjective: "dor ha dois dias",
      objective: "nao informado",
      assessment: "quadro algico provisório",
      plan: "rascunho para revisao medica"
    });

    expect(parsed.specialty).toBe("clinica_medica");
    expect(parsed.aiNotice).toBe(AI_REVIEW_NOTICE);
  });

  it("rejeita consulta sem transcricao", () => {
    expect(() =>
      consultationPayloadSchema.parse({
        transcript: "",
        subjective: "nao informado",
        objective: "nao informado",
        assessment: "nao informado",
        plan: "nao informado"
      })
    ).toThrow();
  });
});

import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/openai", () => ({
  getOpenAIClient: vi.fn()
}));

import {
  buildDefaultClinicalStructuredData,
  buildFallbackClinicalStructuredData,
  mergeAiClinicalExtractionWithDefaults,
  validateClinicalStructuredDataOrThrow
} from "@/lib/ai/clinical-structured.service";
import { clinicalStructuredDataSchema } from "@/lib/clinical-structured/schemas/clinical-structured.schema";

const baseContext = {
  consultationId: "consultation-1",
  consultationDate: "2026-05-02T12:00:00.000Z",
  patient: {
    name: "Maria",
    age: "42",
    sex: "FEMALE",
    cpf: "não informado",
    cns: "não informado"
  },
  professional: {
    name: "Dr. Gabriel",
    council: "CRM",
    councilNumber: "12345",
    specialty: "Clínica médica"
  },
  facility: {
    name: "Clínica",
    cnes: "não informado",
    municipality: "não informado",
    state: "não informado"
  },
  chiefComplaint: "Dor abdominal",
  transcriptRaw: "Paciente relata dor abdominal.",
  clinicalNote: {
    subjective: "Dor abdominal.",
    objective: "não informado",
    assessment: "Sem diagnóstico definitivo.",
    plan: "Revisar conduta."
  },
  transcriptId: "transcript-1",
  clinicalNoteId: "note-1",
  aiModel: "gpt-test",
  promptVersion: "clinical_structured_v1.test"
};

describe("clinical structured defaults and merge", () => {
  it("gera resposta estruturada valida quando a IA nao retorna dados completos", () => {
    const data = buildFallbackClinicalStructuredData(baseContext);

    expect(data.schema_version).toBe("clinical_structured_v1");
    expect(data.patient.name).toBe("Maria");
    expect(data.risk_and_safety.low_confidence_items.length).toBeGreaterThan(0);
    expect(data.soap.limitations).toContain("Não contém diagnóstico definitivo.");
  });

  it("completa payload parcial com defaults e valida no schema final", () => {
    const defaults = buildDefaultClinicalStructuredData(baseContext);
    const data = mergeAiClinicalExtractionWithDefaults(defaults, {
      clinical_data: {
        history_present_illness: {},
        symptoms: {},
        medications: [],
        allergies: []
      },
      risk_and_safety: {
        red_flags: [],
        missing_data: []
      },
      soap: {
        S: "",
        O: "",
        A: "",
        P: ""
      },
      export_texts: {
        copy_to_esus_text: ""
      }
    });

    expect(() => clinicalStructuredDataSchema.parse(data)).not.toThrow();
    expect(data.patient.name).toBe("Maria");
    expect(data.professional.council_number).toBe("12345");
    expect(data.facility.cnes).toBe("não informado");
    expect(data.metadata.source.transcript_id).toBe("transcript-1");
  });

  it("converte strings vazias em nao informado nos campos clinicos", () => {
    const defaults = buildDefaultClinicalStructuredData(baseContext);
    const data = mergeAiClinicalExtractionWithDefaults(defaults, {
      clinical_data: {
        symptoms: {
          positive: [
            {
              name: "",
              details: "",
              source_quote: "",
              confidence: "alta",
              needs_review: false
            }
          ]
        }
      }
    });

    expect(data.clinical_data.symptoms.positive[0]?.name).toBe("não informado");
    expect(data.clinical_data.symptoms.positive[0]?.details).toBe("não informado");
    expect(data.clinical_data.symptoms.positive[0]?.source_quote).toBe("não informado");
  });

  it("substitui SOAP vazio por fallback clinico seguro", () => {
    const defaults = buildDefaultClinicalStructuredData({
      ...baseContext,
      clinicalNote: {
        subjective: "",
        objective: "",
        assessment: "",
        plan: ""
      }
    });
    const data = mergeAiClinicalExtractionWithDefaults(defaults, {
      soap: {
        S: "",
        O: "",
        A: "",
        P: ""
      }
    });

    expect(data.soap.S).toBe("Subjetivo: não informado na transcrição disponível.");
    expect(data.soap.O).toBe("Objetivo: não há dados objetivos relatados na transcrição disponível.");
    expect(data.soap.A).toBe(
      "Avaliação: dados insuficientes para avaliação clínica provisória. Revisão profissional obrigatória."
    );
    expect(data.soap.P).toBe(
      "Plano: complementar anamnese e revisar dados clínicos antes de qualquer conduta."
    );
  });

  it("substitui export_texts vazio por texto seguro para copia", () => {
    const defaults = buildDefaultClinicalStructuredData(baseContext);
    const data = mergeAiClinicalExtractionWithDefaults(defaults, {
      export_texts: {
        copy_to_esus_text: "",
        txt_text: "",
        short_summary: ""
      }
    });

    expect(data.export_texts.copy_to_esus_text).toContain("QUEIXA PRINCIPAL:");
    expect(data.export_texts.copy_to_esus_text).toContain("HISTÓRIA DA DOENÇA ATUAL:");
    expect(data.export_texts.copy_to_esus_text).toContain("ANTECEDENTES:");
    expect(data.export_texts.copy_to_esus_text).toContain("MEDICAMENTOS:");
    expect(data.export_texts.copy_to_esus_text).toContain("ALERGIAS:");
    expect(data.export_texts.copy_to_esus_text).toContain("AVALIAÇÃO:");
    expect(data.export_texts.copy_to_esus_text).toContain("PLANO:");
    expect(data.export_texts.copy_to_esus_text).toContain("AVISO:");
  });

  it("nao permite que a IA invente dados administrativos", () => {
    const defaults = buildDefaultClinicalStructuredData(baseContext);
    const data = mergeAiClinicalExtractionWithDefaults(defaults, {
      patient: {
        cpf: "12345678900",
        cns: "999999999999999"
      },
      professional: {
        council_number: "999999"
      },
      facility: {
        cnes: "1234567"
      }
    });

    expect(data.patient.cpf).toBe("não informado");
    expect(data.patient.cns).toBe("não informado");
    expect(data.professional.council_number).toBe("12345");
    expect(data.facility.cnes).toBe("não informado");
  });

  it("aceita red_flags e missing_data como arrays vazios", () => {
    const defaults = buildDefaultClinicalStructuredData(baseContext);
    const data = mergeAiClinicalExtractionWithDefaults(defaults, {
      risk_and_safety: {
        red_flags: [],
        missing_data: [],
        low_confidence_items: []
      }
    });

    expect(data.risk_and_safety.red_flags).toEqual([]);
    expect(data.risk_and_safety.missing_data).toEqual([]);
    expect(() => validateClinicalStructuredDataOrThrow(data)).not.toThrow();
  });

  it("marca baixa confianca como needs_review true", () => {
    const defaults = buildDefaultClinicalStructuredData(baseContext);
    const data = mergeAiClinicalExtractionWithDefaults(defaults, {
      clinical_data: {
        symptoms: {
          positive: [
            {
              name: "dor",
              details: "relato ambíguo",
              source_quote: "talvez dor",
              confidence: "baixa",
              needs_review: false
            }
          ]
        }
      }
    });

    expect(data.clinical_data.symptoms.positive[0]?.needs_review).toBe(true);
    expect(data.risk_and_safety.low_confidence_items.some((item) => item.field.includes("sintoma positivo"))).toBe(true);
  });

  it("trunca source_quote longo para minimizar conteudo sensivel", () => {
    const defaults = buildDefaultClinicalStructuredData(baseContext);
    const longQuote = "dor ".repeat(200);
    const data = mergeAiClinicalExtractionWithDefaults(defaults, {
      clinical_data: {
        symptoms: {
          positive: [
            {
              name: "dor",
              details: "relato longo",
              source_quote: longQuote,
              confidence: "alta",
              needs_review: false
            }
          ]
        }
      }
    });

    expect(data.clinical_data.symptoms.positive[0]?.source_quote.length).toBeLessThanOrEqual(500);
  });
});

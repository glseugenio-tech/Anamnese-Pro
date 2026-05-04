import { describe, expect, it } from "vitest";
import {
  assertNoSensitiveClinicalDataInPersistedJson,
  containsSensitiveClinicalDataInPersistedJson,
  findSensitiveClinicalDataInPersistedJson,
  hasSensitiveClinicalDataInPersistedJson
} from "@/lib/security/persisted-json-safety";

describe("persisted JSON safety", () => {
  it("detecta chaves clinicas sensiveis em ingles e portugues", () => {
    const payload = {
      dataJson: {
        copy_to_esus_text: "QUEIXA PRINCIPAL: dor",
        source_quote: "Paciente relata dor",
        transcricao: "transcricao completa",
        hda: "Paciente relata sintomas",
        sintomas: ["dor"],
        medicamentos: ["losartana"],
        alergias: ["dipirona"],
        antecedentes: ["HAS"],
        history_present_illness: "HDA",
        symptoms: ["cough"],
        medications: ["drug"],
        allergies: ["allergy"],
        chief_complaint: "dor"
      }
    };

    const matches = findSensitiveClinicalDataInPersistedJson(payload);

    expect(matches).toEqual(expect.arrayContaining([
      "key:copy_to_esus_text",
      "key:source_quote",
      "key:transcricao",
      "key:hda",
      "key:sintomas",
      "key:medicamentos",
      "key:alergias",
      "key:antecedentes",
      "key:history_present_illness",
      "key:symptoms",
      "key:medications",
      "key:allergies",
      "key:chief_complaint"
    ]));
  });

  it("detecta rotulos portugueses e SOAP persistido em claro", () => {
    const payload = {
      clinical: {
        soap: {
          S: "Paciente relata dor abdominal ha dois dias.",
          O: "PA aferida em consulta.",
          A: "AVALIAÇÃO: quadro a esclarecer.",
          P: "PLANO: retorno."
        },
        texto: [
          "HISTÓRIA DA DOENÇA ATUAL",
          "HDA",
          "SINTOMAS",
          "MEDICAMENTOS",
          "ALERGIAS",
          "ANTECEDENTES",
          "CONDUTA",
          "PRESCRIÇÃO",
          "DIAGNÓSTICO",
          "source_quote",
          "copy_to_esus_text"
        ].join("\n")
      }
    };

    expect(containsSensitiveClinicalDataInPersistedJson(payload)).toBe(true);
    expect(findSensitiveClinicalDataInPersistedJson(payload)).toEqual(expect.arrayContaining([
      "key:soap",
      "key:S",
      "key:O",
      "key:A",
      "key:P",
      "term:HDA",
      "term:SINTOMAS",
      "term:MEDICAMENTOS",
      "term:ALERGIAS",
      "term:ANTECEDENTES",
      "term:CONDUTA",
      "term:PRESCRIÇÃO",
      "term:DIAGNÓSTICO",
      "term:source_quote",
      "term:copy_to_esus_text"
    ]));
  });

  it("nao bloqueia chaves SOAP curtas quando nao parecem nota clinica", () => {
    expect(containsSensitiveClinicalDataInPersistedJson({
      preferences: {
        P: "ok"
      }
    })).toBe(false);
  });

  it("aceita metadados seguros", () => {
    const summary = {
      consultationId: "consultation-1",
      schemaVersion: "clinical_structured_v1",
      reviewStatus: "PHYSICIAN_REVIEW_REQUIRED",
      generatedAt: "2026-05-02T12:00:00.000Z",
      exportType: "TXT",
      isDraft: true,
      status: "EXPORTED_DRAFT"
    };

    expect(hasSensitiveClinicalDataInPersistedJson(summary)).toBe(false);
    expect(assertNoSensitiveClinicalDataInPersistedJson(summary)).toBe(summary);
  });

  it("lanca erro antes de persistir JSON aberto sensivel", () => {
    expect(() =>
      assertNoSensitiveClinicalDataInPersistedJson({
        metadata: {
          copy_to_esus_text: "QUEIXA PRINCIPAL: dor"
        }
      }, "ClinicalExport.metadata")
    ).toThrow("dados clinicos sensiveis");
  });
});

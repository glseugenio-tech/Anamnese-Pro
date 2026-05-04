import { describe, expect, it } from "vitest";
import { clinicalStructuredDataSchema } from "@/lib/clinical-structured/schemas/clinical-structured.schema";
import { makeClinicalStructuredData } from "@/tests/fixtures/clinical-structured";

describe("clinicalStructuredDataSchema", () => {
  it("aceita JSON clinico estruturado valido", () => {
    const parsed = clinicalStructuredDataSchema.parse(makeClinicalStructuredData());

    expect(parsed.schema_version).toBe("clinical_structured_v1");
    expect(parsed.review.requires_physician_review).toBe(true);
  });

  it("rejeita JSON sem campos obrigatorios", () => {
    const invalid = makeClinicalStructuredData() as Record<string, unknown>;
    delete invalid.patient;

    expect(() => clinicalStructuredDataSchema.parse(invalid)).toThrow();
  });

  it("aceita identificadores ausentes como nao informado", () => {
    const parsed = clinicalStructuredDataSchema.parse(
      makeClinicalStructuredData({
        patient: {
          ...makeClinicalStructuredData().patient,
          cpf: "não informado",
          cns: "não informado"
        }
      })
    );

    expect(parsed.patient.cpf).toBe("não informado");
    expect(parsed.facility.cnes).toBe("não informado");
  });

  it("mantem baixa confianca como item a revisar", () => {
    const parsed = clinicalStructuredDataSchema.parse(makeClinicalStructuredData());

    expect(parsed.risk_and_safety.low_confidence_items[0]?.suggested_action).toBe(
      "revisar com paciente/profissional"
    );
  });
});

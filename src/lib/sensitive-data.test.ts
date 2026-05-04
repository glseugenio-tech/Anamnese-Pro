import { describe, expect, it } from "vitest";
import { sanitizeAuditMetadata } from "@/lib/sensitive-data";

describe("mascara metadados sensiveis de auditoria", () => {
  it("remove conteudo clinico e identificadores antes de persistir log", () => {
    const sanitized = sanitizeAuditMetadata({
      patientName: "Maria da Silva",
      patientCpf: "123.456.789-10",
      transcript: "Paciente relata dor toracica intensa.",
      format: "json",
      durationSeconds: 42
    });

    expect(sanitized?.patientName).not.toBe("Maria da Silva");
    expect(sanitized?.patientCpf).toBe("***8910");
    expect(sanitized?.transcript).toBe("[masked]");
    expect(sanitized?.format).toBe("json");
    expect(sanitized?.durationSeconds).toBe(42);
  });

  it("mascara conteudo clinico em metadados aninhados", () => {
    const sanitized = sanitizeAuditMetadata({
      request: {
        soap: {
          subjective: "Paciente relata dor forte.",
          plan: "Conteudo clinico sensivel."
        }
      },
      billing: {
        plan: "FREE"
      }
    });

    expect(sanitized?.request).toEqual({
      soap: "[masked]"
    });
    expect(sanitized?.billing).toEqual({ plan: "[masked]" });
  });

  it("nao deixa source_quote ou textos exportados em metadados de auditoria", () => {
    const sanitized = sanitizeAuditMetadata({
      consultationId: "consultation-1",
      structuredDataId: "structured-1",
      exportType: "TXT",
      status: "EXPORTED_DRAFT",
      isDraft: true,
      source_quote: "Paciente relata dor toracica intensa.",
      export_texts: {
        copy_to_esus_text: "QUEIXA PRINCIPAL: dor toracica"
      }
    });

    expect(sanitized?.consultationId).toBe("consultation-1");
    expect(sanitized?.status).toBe("EXPORTED_DRAFT");
    expect(sanitized?.source_quote).toBe("[masked]");
    expect(sanitized?.export_texts).toBe("[masked]");
  });
});

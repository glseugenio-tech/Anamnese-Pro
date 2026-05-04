import { describe, expect, it } from "vitest";
import { buildEsusCopyTextExport } from "@/lib/export/esus-copy-text.exporter";
import { buildStructuredJsonExport } from "@/lib/export/structured-json.exporter";
import { buildStructuredTxtExport } from "@/lib/export/structured-txt.exporter";
import { makeClinicalStructuredData } from "@/tests/fixtures/clinical-structured";

describe("structured exportadores", () => {
  it("gera TXT com cabecalho, aviso IA e SOAP", () => {
    const text = buildStructuredTxtExport(makeClinicalStructuredData());

    expect(text).toContain("ANAMNESE PRO");
    expect(text).toContain("SOAP");
    expect(text).toContain("Documento gerado com apoio de IA");
  });

  it("gera JSON com draft true quando nao revisado", () => {
    const payload = buildStructuredJsonExport(makeClinicalStructuredData());

    expect(payload.format).toBe("clinical_structured_v1");
    expect(payload.draft).toBe(true);
    expect(payload.data.review.requires_physician_review).toBe(true);
  });

  it("inclui aviso de rascunho no texto copiavel antes da revisao", () => {
    const text = buildEsusCopyTextExport(makeClinicalStructuredData());

    expect(text).toContain("RASCUNHO GERADO POR IA");
    expect(text).toContain("QUEIXA PRINCIPAL");
  });
});

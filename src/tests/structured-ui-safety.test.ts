import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function readSource(path: string) {
  return readFileSync(join(process.cwd(), path), "utf8");
}

describe("structured export UI safety", () => {
  it("ConsultationWorkspace nao chama rota legada de exportacao", () => {
    const source = readSource("src/components/ConsultationWorkspace.tsx");

    expect(source).not.toContain("/api/consultations/${consultationId}/export");
    expect(source).not.toContain("requestExport(");
    expect(source).not.toContain("registerExportAudit");
  });

  it("StructuredDataPanel nao contem regex clinica propria nem aceite liberatorio", () => {
    const source = readSource("src/components/structured/StructuredDataPanel.tsx");

    expect(source).not.toContain("responsibilityRiskPatterns");
    expect(source).not.toContain("requiresClinicalResponsibilityAcceptance");
    expect(source).not.toContain("physicianClinicalResponsibilityAccepted");
    expect(source).not.toContain("clinicalResponsibilityAttestationVersion");
    expect(source).not.toMatch(/diagn[oó]stico/i);
    expect(source).not.toMatch(/prescrev/i);
    expect(source).not.toMatch(/\bmg\b/i);
    expect(source).not.toMatch(/\bmcg\b/i);
    expect(source).not.toMatch(/\bml\b/i);
    expect(source).not.toMatch(/pneumonia/i);
    expect(source).not.toMatch(/infarto/i);
    expect(source).not.toMatch(/risco/i);
    expect(source).not.toMatch(/urg[eê]ncia/i);
    expect(source).not.toMatch(/red flag/i);
    expect(source).not.toMatch(/sinal de alerta/i);
  });

  it("StructuredDataPanel chama o endpoint safety-check", () => {
    const source = readSource("src/components/structured/StructuredDataPanel.tsx");

    expect(source).toContain("/structured-data/safety-check");
  });
});

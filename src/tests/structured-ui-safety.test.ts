import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { shouldBlockStructuredClinicalUi } from "@/components/structured/StructuredDataPanel";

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

  it("StructuredDataPanel bloqueia UI para blocked, safe false e severidade alta", () => {
    expect(shouldBlockStructuredClinicalUi(null)).toBe(false);
    expect(shouldBlockStructuredClinicalUi({
      safe: true,
      blocked: true,
      severity: "low",
      findings: [],
      requiredActions: [],
      allowedForFinalExport: false
    })).toBe(true);
    expect(shouldBlockStructuredClinicalUi({
      safe: false,
      blocked: false,
      severity: "medium",
      findings: [],
      requiredActions: [],
      allowedForFinalExport: false
    })).toBe(true);
    expect(shouldBlockStructuredClinicalUi({
      safe: true,
      blocked: false,
      severity: "high",
      findings: [],
      requiredActions: [],
      allowedForFinalExport: false
    })).toBe(true);
    expect(shouldBlockStructuredClinicalUi({
      safe: true,
      blocked: false,
      severity: "critical",
      findings: [],
      requiredActions: [],
      allowedForFinalExport: false
    })).toBe(true);
  });

  it("StructuredDataPanel nao renderiza payload ou acoes quando safety-check bloqueia", () => {
    const source = readSource("src/components/structured/StructuredDataPanel.tsx");

    expect(source).toContain(") : isSafetyBlocked || !displayData ? (");
    expect(source.indexOf("<SafetyBlockedPanel")).toBeLessThan(source.indexOf("<StructuredExportButtons"));
    expect(source.indexOf("<SafetyBlockedPanel")).toBeLessThan(source.indexOf("<EsusCopyBox"));
    expect(source.indexOf("<SafetyBlockedPanel")).toBeLessThan(source.indexOf("<ClinicalStructuredViewer"));
    expect(source.indexOf("<SafetyBlockedPanel")).toBeLessThan(source.indexOf("<ReviewStructuredDataButton"));
    expect(source).not.toContain("finding.message");
    expect(source).not.toContain("finding.field");
    expect(source).not.toContain("safetyCheck.requiredActions.map");
  });

  it("componentes filhos exigem safeToDisplay", () => {
    const viewer = readSource("src/components/structured/ClinicalStructuredViewer.tsx");
    const copyBox = readSource("src/components/structured/EsusCopyBox.tsx");
    const exports = readSource("src/components/structured/StructuredExportButtons.tsx");
    const review = readSource("src/components/structured/ReviewStructuredDataButton.tsx");

    expect(viewer).toContain("safeToDisplay: boolean");
    expect(viewer).toContain("safeToDisplay !== true");
    expect(copyBox).toContain("safeToDisplay: boolean");
    expect(copyBox).toContain("safeToDisplay !== true");
    expect(exports).toContain("blockedBySafetyGuard");
    expect(review).toContain("blockedBySafetyGuard");
  });

  it("endpoint de display usa resposta sanitizada", () => {
    const source = readSource("src/app/api/consultations/[id]/structured-data/route.ts");
    const displayResponse = readSource("src/lib/clinical-structured/display-response.ts");

    expect(source).toContain("toStructuredDataDisplayResponse");
    expect(displayResponse).toContain("data: safeToDisplay ? data : null");
    expect(displayResponse).toContain("sanitizeSafetyCheckForDisplay");
  });
});

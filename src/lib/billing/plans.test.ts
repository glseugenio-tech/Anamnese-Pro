import { describe, expect, it } from "vitest";
import {
  evaluateConsultationUsage,
  getPlanDefinition,
  planAllowsFeature
} from "@/lib/billing/plans";

describe("billing plan rules", () => {
  it("bloqueia usuario Free apos 5 consultas no mes", () => {
    const free = getPlanDefinition("FREE");
    const usage = evaluateConsultationUsage(free, 5);

    expect(usage.canCreateConsultation).toBe(false);
    expect(usage.remainingConsultations).toBe(0);
  });

  it("nao bloqueia usuario Pro por limite fixo de consultas", () => {
    const pro = getPlanDefinition("PRO");
    const usage = evaluateConsultationUsage(pro, 250);

    expect(usage.canCreateConsultation).toBe(true);
    expect(usage.consultationLimit).toBeNull();
  });

  it("bloqueia exportacao PDF no Free", () => {
    const free = getPlanDefinition("FREE");

    expect(planAllowsFeature(free, "pdf_export")).toBe(false);
    expect(planAllowsFeature(free, "txt_export")).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { evaluateExportPermission } from "@/lib/export-rules";

const freeEntitlements = {
  txtExport: true,
  pdfExport: false,
  jsonExport: false
};

const proEntitlements = {
  txtExport: true,
  pdfExport: true,
  jsonExport: true
};

describe("regras de exportacao", () => {
  it("permite TXT no Free e bloqueia JSON/PDF pelo plano", () => {
    expect(
      evaluateExportPermission({ format: "txt", reviewed: false, entitlements: freeEntitlements })
    ).toEqual({ allowed: true });
    expect(
      evaluateExportPermission({
        format: "json",
        reviewed: false,
        entitlements: freeEntitlements
      })
    ).toEqual({ allowed: false, reason: "json_plan_blocked" });
    expect(
      evaluateExportPermission({
        format: "pdf",
        reviewed: true,
        entitlements: freeEntitlements
      })
    ).toEqual({ allowed: false, reason: "pdf_plan_blocked" });
  });

  it("bloqueia PDF antes da revisao mesmo no Pro", () => {
    expect(
      evaluateExportPermission({ format: "pdf", reviewed: false, entitlements: proEntitlements })
    ).toEqual({ allowed: false, reason: "pdf_requires_review" });
  });

  it("permite PDF revisado no Pro", () => {
    expect(
      evaluateExportPermission({ format: "pdf", reviewed: true, entitlements: proEntitlements })
    ).toEqual({ allowed: true });
  });
});

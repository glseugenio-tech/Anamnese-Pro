export type ExportFormat = "txt" | "pdf" | "json" | "copy_soap" | "copy_full" | "copy_summary";

export type ExportEntitlements = {
  txtExport: boolean;
  pdfExport: boolean;
  jsonExport: boolean;
};

export function evaluateExportPermission(input: {
  format: ExportFormat;
  reviewed: boolean;
  entitlements: ExportEntitlements;
}) {
  if (input.format === "txt") {
    return input.entitlements.txtExport
      ? { allowed: true as const }
      : { allowed: false as const, reason: "txt_plan_blocked" };
  }

  if (input.format === "json") {
    return input.entitlements.jsonExport
      ? { allowed: true as const }
      : { allowed: false as const, reason: "json_plan_blocked" };
  }

  if (input.format === "pdf") {
    if (!input.entitlements.pdfExport) {
      return { allowed: false as const, reason: "pdf_plan_blocked" };
    }

    if (!input.reviewed) {
      return { allowed: false as const, reason: "pdf_requires_review" };
    }

    return { allowed: true as const };
  }

  return { allowed: true as const };
}

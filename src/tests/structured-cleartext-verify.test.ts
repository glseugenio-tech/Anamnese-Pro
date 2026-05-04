import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

describe("verify no cleartext clinical JSON", () => {
  it("falha quando encontra dado clinico em claro", async () => {
    const { inspectPersistedClinicalJsonRecords } = await import(
      "../../scripts/verify-no-cleartext-clinical-json"
    );

    const findings = inspectPersistedClinicalJsonRecords([
      {
        entityType: "ClinicalStructuredData",
        id: "structured-1",
        fields: {
          dataJson: {
            copy_to_esus_text: "QUEIXA PRINCIPAL: dor",
            soap: {
              S: "Paciente relata sintomas ha dois dias."
            }
          }
        }
      }
    ]);

    expect(findings).toEqual([
      {
        entityType: "ClinicalStructuredData",
        id: "structured-1",
        field: "dataJson"
      }
    ]);
  });

  it("passa quando ha somente metadados seguros", async () => {
    const { inspectPersistedClinicalJsonRecords } = await import(
      "../../scripts/verify-no-cleartext-clinical-json"
    );

    const findings = inspectPersistedClinicalJsonRecords([
      {
        entityType: "AuditLog",
        id: "audit-1",
        fields: {
          metadata: {
            consultationId: "consultation-1",
            schemaVersion: "clinical_structured_v1",
            reviewStatus: "PHYSICIAN_REVIEW_REQUIRED",
            exportType: "TXT",
            isDraft: true,
            status: "EXPORTED_DRAFT"
          }
        }
      }
    ]);

    expect(findings).toEqual([]);
  });
});

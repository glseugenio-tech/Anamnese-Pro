import { describe, expect, it } from "vitest";
import { mapClinicalStructuredDataToEsusPreview } from "@/lib/integrations/esus/esus-preview.mapper";
import { makeClinicalStructuredData } from "@/tests/fixtures/clinical-structured";

describe("mapClinicalStructuredDataToEsusPreview", () => {
  it("gera preview sem submissao oficial", () => {
    const preview = mapClinicalStructuredDataToEsusPreview(makeClinicalStructuredData());

    expect(preview.integration_level).toBe("level_2_structured_export_only");
    expect(preview.official_submission).toBe(false);
    expect(preview.notice).toContain("não realiza envio ao e-SUS");
    expect(preview.mapped_fields.motivo_atendimento).toBe("Dor abdominal");
  });
});

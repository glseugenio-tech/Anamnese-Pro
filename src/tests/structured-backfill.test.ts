import { afterEach, describe, expect, it, vi } from "vitest";
import { makeClinicalStructuredData } from "@/tests/fixtures/clinical-structured";
import { hasSensitiveClinicalDataInPersistedJson } from "@/lib/security/persisted-json-safety";

vi.mock("server-only", () => ({}));

const encryptionKey = Buffer.alloc(32, 11).toString("base64");

function stubBaseEnv(overrides: Record<string, string | undefined> = {}) {
  vi.stubEnv("NODE_ENV", overrides.NODE_ENV ?? "test");
  vi.stubEnv("DATABASE_URL", overrides.DATABASE_URL ?? "postgresql://user:pass@localhost:5432/anamnese_test");
  vi.stubEnv("AUTH_SECRET", overrides.AUTH_SECRET ?? "test-auth-secret-with-at-least-32-chars");
  vi.stubEnv("ENCRYPTION_KEY", overrides.ENCRYPTION_KEY ?? encryptionKey);
  vi.stubEnv("DATA_ENCRYPTION_KEY", overrides.DATA_ENCRYPTION_KEY ?? "");
}

describe("structured clinical encryption backfill", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("criptografa dataJson antigo e limpa conteudo clinico em claro", async () => {
    stubBaseEnv();
    const { buildStructuredClinicalEncryptionBackfillUpdate } = await import(
      "../../scripts/backfill-structured-clinical-encryption"
    );
    const legacyData = makeClinicalStructuredData({
      soap: {
        ...makeClinicalStructuredData().soap,
        S: "Paciente relata dor abdominal intensa.",
        O: "Sem alteracao objetiva informada.",
        A: "Quadro sem diagnostico definitivo.",
        P: "Rascunho para revisao."
      },
      consultation: {
        ...makeClinicalStructuredData().consultation,
        chief_complaint: {
          ...makeClinicalStructuredData().consultation.chief_complaint,
          source_quote: "source_quote da queixa principal"
        }
      },
      clinical_data: {
        ...makeClinicalStructuredData().clinical_data,
        history_present_illness: {
          summary: "HDA: dor abdominal intensa.",
          timeline: [
            {
              event: "inicio",
              time_reference: "ontem",
              source_quote: "HISTORIA DA DOENCA ATUAL",
              confidence: "alta"
            }
          ]
        },
        symptoms: {
          positive: [
            {
              name: "sintomas abdominais",
              details: "dor",
              source_quote: "SINTOMAS",
              confidence: "alta",
              needs_review: false
            }
          ],
          negative: []
        },
        medications: [
          {
            name: "losartana",
            dose: "50mg",
            frequency: "diaria",
            source_quote: "MEDICAMENTOS",
            confidence: "alta",
            needs_review: false
          }
        ],
        allergies: [
          {
            substance: "dipirona",
            reaction: "urticaria",
            source_quote: "ALERGIAS",
            confidence: "alta"
          }
        ],
        past_medical_history: [
          {
            value: "HAS",
            details: "ANTECEDENTES",
            source_quote: "ANTECEDENTES",
            confidence: "alta"
          }
        ]
      },
      export_texts: {
        ...makeClinicalStructuredData().export_texts,
        copy_to_esus_text: "QUEIXA PRINCIPAL:\nDor abdominal intensa"
      }
    });

    const update = buildStructuredClinicalEncryptionBackfillUpdate({
      id: "structured-legacy-1",
      dataJson: legacyData,
      encryptedClinicalPayload: null,
      esusPreviewJson: null,
      fhirPreviewJson: null,
      validationStatus: "VALID"
    });

    expect(update.outcome).toBe("encrypted");
    if (update.outcome !== "encrypted") throw new Error("backfill nao criptografou");
    expect(update.data.encryptedClinicalPayload).toBeTruthy();
    expect(JSON.stringify(update.data.encryptedClinicalPayload)).not.toContain("Dor abdominal intensa");
    expect(hasSensitiveClinicalDataInPersistedJson(update.data.dataJson)).toBe(false);
    expect(hasSensitiveClinicalDataInPersistedJson(update.data.publicSummaryJson)).toBe(false);
  });

  it("marca requires_regeneration quando nao consegue validar ou criptografar com seguranca", async () => {
    stubBaseEnv();
    const { buildStructuredClinicalEncryptionBackfillUpdate } = await import(
      "../../scripts/backfill-structured-clinical-encryption"
    );

    const update = buildStructuredClinicalEncryptionBackfillUpdate({
      id: "structured-legacy-2",
      dataJson: {
        soap: {
          S: "Subjetivo sensivel",
          P: "Plano sensivel"
        },
        copy_to_esus_text: "QUEIXA PRINCIPAL: dor"
      },
      encryptedClinicalPayload: null,
      esusPreviewJson: null,
      fhirPreviewJson: null,
      validationStatus: "VALID"
    });

    expect(update.outcome).toBe("requires_regeneration");
    if (update.outcome !== "requires_regeneration") throw new Error("backfill nao marcou regeneracao");
    expect(JSON.stringify(update.data)).toContain("requires_regeneration");
    expect(hasSensitiveClinicalDataInPersistedJson(update.data.dataJson)).toBe(false);
    expect(update.data.validationStatus).toBe("NEEDS_REVIEW");
  });

  it("minimiza dataJson antigo quando payload criptografado ja existe", async () => {
    stubBaseEnv();
    const { buildStructuredClinicalEncryptionBackfillUpdate } = await import(
      "../../scripts/backfill-structured-clinical-encryption"
    );

    const update = buildStructuredClinicalEncryptionBackfillUpdate({
      id: "structured-legacy-3",
      dataJson: {
        soap: {
          S: "Paciente relata sintomas ha dois dias.",
          A: "DIAGNOSTICO: pneumonia."
        },
        source_quote: "transcricao completa"
      },
      encryptedClinicalPayload: "enc:v1:payload",
      esusPreviewJson: null,
      fhirPreviewJson: null,
      validationStatus: "VALID"
    });

    expect(update.outcome).toBe("minimized");
    if (update.outcome !== "minimized") throw new Error("backfill nao minimizou");
    expect(hasSensitiveClinicalDataInPersistedJson(update.data.dataJson)).toBe(false);
    expect(hasSensitiveClinicalDataInPersistedJson(update.data.publicSummaryJson)).toBe(false);
  });
});

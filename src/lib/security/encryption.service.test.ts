import { afterEach, describe, expect, it, vi } from "vitest";
import { makeClinicalStructuredData } from "@/tests/fixtures/clinical-structured";

vi.mock("server-only", () => ({}));

const encryptionKey = Buffer.alloc(32, 7).toString("base64");

function stubBaseEnv(overrides: Record<string, string | undefined> = {}) {
  vi.stubEnv("NODE_ENV", overrides.NODE_ENV ?? "test");
  vi.stubEnv("DATABASE_URL", overrides.DATABASE_URL ?? "postgresql://user:pass@localhost:5432/anamnese_test");
  vi.stubEnv("AUTH_SECRET", overrides.AUTH_SECRET ?? "test-auth-secret-with-at-least-32-chars");
  vi.stubEnv("ENCRYPTION_KEY", overrides.ENCRYPTION_KEY ?? encryptionKey);
  vi.stubEnv("DATA_ENCRYPTION_KEY", overrides.DATA_ENCRYPTION_KEY ?? "");
}

describe("clinical payload encryption and minimization", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("encryptJson/decryptJson preserva o payload sem manter texto sensivel em claro", async () => {
    stubBaseEnv();
    vi.resetModules();
    const { decryptJson, encryptJson, serializeEncryptedPayload } = await import(
      "@/lib/security/encryption.service"
    );

    const payload = {
      soap: "Paciente relata dor abdominal intensa.",
      export_texts: "TEXTO PARA e-SUS"
    };
    const encrypted = serializeEncryptedPayload(encryptJson(payload));

    expect(encrypted).toBeTruthy();
    expect(encrypted).not.toContain("dor abdominal");
    expect(encrypted).not.toContain("TEXTO PARA e-SUS");
    expect(decryptJson(encrypted)).toEqual(payload);
  });

  it("falha em producao quando ENCRYPTION_KEY/DATA_ENCRYPTION_KEY nao esta configurada", async () => {
    stubBaseEnv({
      NODE_ENV: "production",
      AUTH_SECRET: "production-auth-secret-with-more-than-32-chars",
      ENCRYPTION_KEY: "",
      DATA_ENCRYPTION_KEY: ""
    });
    vi.resetModules();
    const { encryptJson } = await import("@/lib/security/encryption.service");

    expect(() => encryptJson({ clinical: "sensivel" })).toThrow(
      "ENCRYPTION_KEY ou DATA_ENCRYPTION_KEY obrigatoria em producao."
    );
  });

  it("monta storage com resumo publico minimo e payload clinico criptografado", async () => {
    stubBaseEnv();
    vi.resetModules();
    const {
      buildStructuredDataStoragePayload,
      buildStructuredDataVersionStoragePayload
    } = await import(
      "@/services/structured-clinical-export.service"
    );
    const data = makeClinicalStructuredData({
      soap: {
        ...makeClinicalStructuredData().soap,
        S: "Paciente relata dor abdominal intensa e nausea.",
        P: "Plano seguro para revisao profissional."
      },
      export_texts: {
        copy_to_esus_text: "QUEIXA PRINCIPAL:\nDor abdominal intensa",
        txt_text: "Dor abdominal intensa",
        short_summary: "Dor abdominal"
      }
    });

    const storage = buildStructuredDataStoragePayload(data);
    const versionStorage = buildStructuredDataVersionStoragePayload(data);
    const publicJson = JSON.stringify(storage.dataJson);
    const publicPreviewJson = JSON.stringify({
      esusPreviewJson: storage.esusPreviewJson,
      fhirPreviewJson: storage.fhirPreviewJson
    });
    const versionPublicJson = JSON.stringify(versionStorage.dataJson);
    const encryptedPayload = storage.encryptedClinicalPayload ?? "";
    const encryptedVersionPayload = versionStorage.encryptedDataJson ?? "";

    expect(publicJson).toContain("[encrypted]");
    expect(publicJson).not.toContain("Dor abdominal intensa");
    expect(publicJson).not.toContain("Paciente relata dor abdominal");
    expect(publicJson).not.toContain("QUEIXA PRINCIPAL");
    expect(publicJson).not.toContain("source_quote");
    expect(publicJson).not.toContain("soap");
    expect(publicPreviewJson).not.toContain("Dor abdominal intensa");
    expect(publicPreviewJson).not.toContain("QUEIXA PRINCIPAL");
    expect(versionPublicJson).not.toContain("Dor abdominal intensa");
    expect(versionPublicJson).not.toContain("QUEIXA PRINCIPAL");
    expect(versionPublicJson).not.toContain("source_quote");
    expect(versionPublicJson).not.toContain("soap");
    expect(encryptedPayload).not.toContain("Dor abdominal intensa");
    expect(encryptedPayload).not.toContain("QUEIXA PRINCIPAL");
    expect(encryptedVersionPayload).not.toContain("Dor abdominal intensa");
    expect(encryptedVersionPayload).not.toContain("QUEIXA PRINCIPAL");
    expect(storage.encryptionVersion).toBe("aes-256-gcm:v1");
  });
});

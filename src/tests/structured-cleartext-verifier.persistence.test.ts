import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { containsSensitiveClinicalDataInPersistedJson } from "@/lib/security/persisted-json-safety";

vi.mock("server-only", () => ({}));

const suffix = `cleartext-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const organizationId = `org-${suffix}`;
const doctorId = `doctor-${suffix}`;
const consultationId = `consultation-${suffix}`;
const negativeConsultationId = `consultation-negative-${suffix}`;
const structuredDataId = `structured-${suffix}`;
const negativeStructuredDataId = `structured-negative-${suffix}`;
const exportId = `export-${suffix}`;
const auditLogId = `audit-${suffix}`;

let prisma: typeof import("@/lib/prisma").prisma;
let runStructuredClinicalEncryptionBackfill: typeof import("../../scripts/backfill-structured-clinical-encryption").runStructuredClinicalEncryptionBackfill;
let verifyNoCleartextClinicalJson: typeof import("../../scripts/verify-no-cleartext-clinical-json").verifyNoCleartextClinicalJson;

function localDatabaseUrl() {
  try {
    const envFile = readFileSync(join(process.cwd(), ".env"), "utf8");
    const match = envFile.match(/^DATABASE_URL=(?:"([^"]+)"|(.+))$/m);
    return match?.[1] || match?.[2] || process.env.DATABASE_URL || "";
  } catch {
    return process.env.DATABASE_URL || "";
  }
}

function legacyPreviewCleartext() {
  return {
    SOAP: {
      S: "Subjetivo do preview legado.",
      O: "Objetivo do preview legado.",
      A: "Avaliacao do preview legado.",
      P: "Plano do preview legado."
    },
    copy_to_esus_text: "QUEIXA PRINCIPAL: texto legado para copia.",
    source_quote: "Trecho legado da transcricao."
  };
}

describe.sequential("cleartext clinical preview backfill persistence", () => {
  beforeAll(async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("DATABASE_URL", localDatabaseUrl());
    vi.stubEnv("AUTH_SECRET", "test-auth-secret-with-at-least-32-chars");
    vi.stubEnv("ENCRYPTION_KEY", Buffer.alloc(32, 12).toString("base64"));
    vi.stubEnv("DATA_ENCRYPTION_KEY", "");

    ({ prisma } = await import("@/lib/prisma"));
    ({ runStructuredClinicalEncryptionBackfill } = await import(
      "../../scripts/backfill-structured-clinical-encryption"
    ));
    ({ verifyNoCleartextClinicalJson } = await import(
      "../../scripts/verify-no-cleartext-clinical-json"
    ));

    await prisma.organization.create({
      data: {
        id: organizationId,
        name: "Cleartext Backfill Test Org",
        slug: `cleartext-backfill-${suffix}`
      }
    });

    await prisma.user.create({
      data: {
        id: doctorId,
        organizationId,
        name: "Dr. Cleartext",
        email: `cleartext-${suffix}@example.com`,
        passwordHash: "hash",
        role: "DOCTOR"
      }
    });

    await prisma.consultation.createMany({
      data: [
        {
          id: consultationId,
          organizationId,
          doctorId,
          patientName: "Paciente Ficticio",
          patientAge: "40",
          patientSex: "NOT_INFORMED",
          chiefComplaint: "Nao informado",
          transcript: "minimizado",
          subjective: "S",
          objective: "O",
          assessment: "A",
          plan: "P"
        },
        {
          id: negativeConsultationId,
          organizationId,
          doctorId,
          patientName: "Paciente Ficticio Negativo",
          patientAge: "41",
          patientSex: "NOT_INFORMED",
          chiefComplaint: "Nao informado",
          transcript: "minimizado",
          subjective: "S",
          objective: "O",
          assessment: "A",
          plan: "P"
        }
      ]
    });
  });

  afterAll(async () => {
    await prisma.organization.deleteMany({ where: { id: organizationId } });
    await prisma.$disconnect();
    vi.unstubAllEnvs();
  });

  it("falha no verificador quando previews legados contem cleartext clinico", async () => {
    await prisma.clinicalStructuredData.create({
      data: {
        id: negativeStructuredDataId,
        consultationId: negativeConsultationId,
        doctorId,
        organizationId,
        schemaVersion: "clinical_structured_v1",
        dataJson: { clinical_payload_status: "legacy" },
        publicSummaryJson: { clinical_payload_status: "legacy" },
        encryptedClinicalPayload: "enc:v1:payload",
        encryptionVersion: "aes-256-gcm:v1",
        esusPreviewJson: legacyPreviewCleartext(),
        fhirPreviewJson: legacyPreviewCleartext(),
        reviewStatus: "PHYSICIAN_REVIEW_REQUIRED",
        validationStatus: "NEEDS_REVIEW"
      }
    });

    const findings = await verifyNoCleartextClinicalJson();

    expect(findings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          entityType: "ClinicalStructuredData",
          id: negativeStructuredDataId,
          field: "esusPreviewJson"
        }),
        expect.objectContaining({
          entityType: "ClinicalStructuredData",
          id: negativeStructuredDataId,
          field: "fhirPreviewJson"
        })
      ])
    );
  });

  it("limpa previews, versoes e metadados legados e deixa findings vazio", async () => {
    await prisma.clinicalStructuredData.create({
      data: {
        id: structuredDataId,
        consultationId,
        doctorId,
        organizationId,
        schemaVersion: "clinical_structured_v1",
        dataJson: { clinical_payload_status: "legacy" },
        publicSummaryJson: { clinical_payload_status: "legacy" },
        encryptedClinicalPayload: "enc:v1:payload",
        encryptionVersion: "aes-256-gcm:v1",
        esusPreviewJson: legacyPreviewCleartext(),
        fhirPreviewJson: legacyPreviewCleartext(),
        reviewStatus: "PHYSICIAN_REVIEW_REQUIRED",
        validationStatus: "NEEDS_REVIEW"
      }
    });

    await prisma.clinicalStructuredDataVersion.create({
      data: {
        structuredDataId,
        versionNumber: 1,
        dataJson: {
          SOAP: {
            S: "Subjetivo legado de versao.",
            P: "Plano legado de versao."
          },
          source_quote: "Trecho legado de versao."
        },
        encryptedDataJson: "enc:v1:version-payload",
        encryptionVersion: "aes-256-gcm:v1",
        changedById: doctorId,
        changeReason: "legacy test"
      }
    });

    await prisma.clinicalExport.create({
      data: {
        id: exportId,
        consultationId,
        structuredDataId,
        userId: doctorId,
        organizationId,
        exportType: "ESUS_PREVIEW",
        status: "EXPORTED_DRAFT",
        isDraft: true,
        reviewStatusAtExport: "PHYSICIAN_REVIEW_REQUIRED",
        metadata: legacyPreviewCleartext()
      }
    });

    await prisma.auditLog.create({
      data: {
        id: auditLogId,
        organizationId,
        userId: doctorId,
        doctorId,
        consultationId,
        action: "ESUS_PREVIEW_DRAFT",
        entityType: "ClinicalExport",
        entityId: exportId,
        metadata: legacyPreviewCleartext()
      }
    });

    const report = await runStructuredClinicalEncryptionBackfill();
    const structured = await prisma.clinicalStructuredData.findMany({
      where: {
        id: {
          in: [structuredDataId, negativeStructuredDataId]
        }
      },
      select: {
        esusPreviewJson: true,
        fhirPreviewJson: true
      }
    });
    const version = await prisma.clinicalStructuredDataVersion.findFirstOrThrow({
      where: { structuredDataId },
      select: { dataJson: true }
    });
    const exportRecord = await prisma.clinicalExport.findUniqueOrThrow({
      where: { id: exportId },
      select: { metadata: true }
    });
    const auditLog = await prisma.auditLog.findUniqueOrThrow({
      where: { id: auditLogId },
      select: { metadata: true }
    });
    const findings = await verifyNoCleartextClinicalJson();

    expect(report.previewsLimpos).toBeGreaterThanOrEqual(2);
    expect(structured.every((record) => record.esusPreviewJson === null)).toBe(true);
    expect(structured.every((record) => record.fhirPreviewJson === null)).toBe(true);
    expect(containsSensitiveClinicalDataInPersistedJson(version.dataJson)).toBe(false);
    expect(containsSensitiveClinicalDataInPersistedJson(exportRecord.metadata)).toBe(false);
    expect(containsSensitiveClinicalDataInPersistedJson(auditLog.metadata)).toBe(false);
    expect(findings).toEqual([]);
  });
});

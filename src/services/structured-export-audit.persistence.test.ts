import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Prisma } from "@/generated/prisma/client.ts";
import { makeClinicalStructuredData } from "@/tests/fixtures/clinical-structured";

vi.mock("server-only", () => ({}));

const suffix = `audit-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const organizationId = `org-${suffix}`;
const doctorId = `doctor-${suffix}`;
const consultationId = `consultation-${suffix}`;
const unsafeConsultationId = `consultation-unsafe-${suffix}`;
const structuredDataId = `structured-${suffix}`;
const unsafeStructuredDataId = `structured-unsafe-${suffix}`;

const session = {
  user: {
    id: doctorId,
    name: "Dr. Audit",
    email: `audit-${suffix}@example.com`,
    organizationId,
    organizationName: "Audit Test Org",
    role: "DOCTOR" as const
  }
};

let prisma: typeof import("@/lib/prisma").prisma;
let registerStructuredClinicalExport: typeof import("@/services/structured-clinical-export.service").registerStructuredClinicalExport;
let buildStructuredDataStoragePayload: typeof import("@/services/structured-clinical-export.service").buildStructuredDataStoragePayload;
let reviewStructuredData: typeof import("@/services/structured-clinical-export.service").reviewStructuredData;

function localDatabaseUrl() {
  try {
    const envFile = readFileSync(join(process.cwd(), ".env"), "utf8");
    const match = envFile.match(/^DATABASE_URL=(?:"([^"]+)"|(.+))$/m);
    return match?.[1] || match?.[2] || process.env.DATABASE_URL || "";
  } catch {
    return process.env.DATABASE_URL || "";
  }
}

describe("structured export audit persistence", () => {
  beforeAll(async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("DATABASE_URL", localDatabaseUrl());
    vi.stubEnv("AUTH_SECRET", "test-auth-secret-with-at-least-32-chars");
    vi.stubEnv("ENCRYPTION_KEY", Buffer.alloc(32, 9).toString("base64"));

    ({ prisma } = await import("@/lib/prisma"));
    ({
      buildStructuredDataStoragePayload,
      registerStructuredClinicalExport,
      reviewStructuredData
    } = await import("@/services/structured-clinical-export.service"));

    await prisma.organization.create({
      data: {
        id: organizationId,
        name: "Audit Test Org",
        slug: `audit-test-${suffix}`
      }
    });

    await prisma.user.create({
      data: {
        id: doctorId,
        organizationId,
        name: "Dr. Audit",
        email: `audit-${suffix}@example.com`,
        passwordHash: "hash",
        role: "DOCTOR"
      }
    });

    await prisma.consultation.create({
      data: {
        id: consultationId,
        organizationId,
        doctorId,
        patientName: "Paciente Teste",
        patientAge: "42",
        patientSex: "NOT_INFORMED",
        chiefComplaint: "Dor",
        transcript: "transcricao minimizada",
        subjective: "S",
        objective: "O",
        assessment: "A",
        plan: "P"
      }
    });

    await prisma.clinicalStructuredData.create({
      data: {
        id: structuredDataId,
        consultationId,
        doctorId,
        organizationId,
        schemaVersion: "clinical_structured_v1",
        dataJson: { clinical_payload: "[encrypted]" },
        publicSummaryJson: { clinical_payload: "[encrypted]" },
        encryptedClinicalPayload: "encrypted-test-payload",
        encryptionVersion: "aes-256-gcm:v1",
        esusPreviewJson: Prisma.JsonNull,
        fhirPreviewJson: Prisma.JsonNull,
        reviewStatus: "PHYSICIAN_REVIEW_REQUIRED",
        validationStatus: "NEEDS_REVIEW"
      }
    });

    await prisma.consultation.create({
      data: {
        id: unsafeConsultationId,
        organizationId,
        doctorId,
        patientName: "Paciente Unsafe",
        patientAge: "42",
        patientSex: "NOT_INFORMED",
        chiefComplaint: "Dor",
        transcript: "transcricao minimizada",
        subjective: "S",
        objective: "O",
        assessment: "A",
        plan: "P"
      }
    });

    const unsafeData = makeClinicalStructuredData({
      consultation: {
        ...makeClinicalStructuredData().consultation,
        consultation_id: unsafeConsultationId
      },
      soap: {
        ...makeClinicalStructuredData().soap,
        P: "Prescrever AAS 100mg 1x ao dia."
      },
      export_texts: {
        ...makeClinicalStructuredData().export_texts,
        copy_to_esus_text: "PLANO:\nPrescrever AAS 100mg 1x ao dia.",
        txt_text: "PLANO:\nPrescrever AAS 100mg 1x ao dia."
      }
    });
    await prisma.clinicalStructuredData.create({
      data: {
        id: unsafeStructuredDataId,
        consultationId: unsafeConsultationId,
        doctorId,
        organizationId,
        schemaVersion: "clinical_structured_v1",
        ...buildStructuredDataStoragePayload(unsafeData),
        reviewStatus: "PHYSICIAN_REVIEW_REQUIRED",
        validationStatus: "NEEDS_REVIEW"
      }
    });
  });

  afterAll(async () => {
    await prisma.organization.deleteMany({ where: { id: organizationId } });
    await prisma.$disconnect();
  });

  it("persiste ClinicalExport e AuditLog para sucessos, bloqueios e falhas sem metadados sensiveis", async () => {
    const attempts = [
      { exportType: "COPY_TEXT", status: "EXPORTED_DRAFT", isDraft: true, reviewStatus: "PHYSICIAN_REVIEW_REQUIRED" },
      { exportType: "COPY_TEXT", status: "EXPORTED_FINAL", isDraft: false, reviewStatus: "PHYSICIAN_REVIEWED" },
      { exportType: "TXT", status: "EXPORTED_DRAFT", isDraft: true, reviewStatus: "PHYSICIAN_REVIEW_REQUIRED" },
      { exportType: "JSON", status: "EXPORTED_DRAFT", isDraft: true, reviewStatus: "PHYSICIAN_REVIEW_REQUIRED" },
      {
        exportType: "PDF",
        status: "BLOCKED_REQUIRES_REVIEW",
        isDraft: false,
        reviewStatus: "PHYSICIAN_REVIEW_REQUIRED",
        errorCode: "PDF_FINAL_REQUIRES_REVIEW"
      },
      { exportType: "PDF", status: "EXPORTED_FINAL", isDraft: false, reviewStatus: "PHYSICIAN_REVIEWED" },
      { exportType: "ESUS_PREVIEW", status: "EXPORTED_DRAFT", isDraft: true, reviewStatus: "PHYSICIAN_REVIEW_REQUIRED" },
      { exportType: "FHIR_PREVIEW", status: "EXPORTED_DRAFT", isDraft: true, reviewStatus: "PHYSICIAN_REVIEW_REQUIRED" },
      {
        exportType: "TXT",
        status: "NOT_FOUND_STRUCTURED_DATA",
        isDraft: true,
        reviewStatus: "NOT_FOUND_STRUCTURED_DATA",
        structuredDataId: null,
        errorCode: "STRUCTURED_DATA_NOT_FOUND"
      },
      {
        exportType: "FHIR_PREVIEW",
        status: "FAILED",
        isDraft: true,
        reviewStatus: "PHYSICIAN_REVIEW_REQUIRED",
        errorCode: "FHIR_PREVIEW_FAILED"
      }
    ] as const;

    for (const attempt of attempts) {
      await registerStructuredClinicalExport({
        session,
        consultationId,
        structuredDataId: "structuredDataId" in attempt ? attempt.structuredDataId : structuredDataId,
        exportType: attempt.exportType,
        status: attempt.status,
        isDraft: attempt.isDraft,
        reviewStatus: attempt.reviewStatus,
        schemaVersion: "clinical_structured_v1",
        errorCode: "errorCode" in attempt ? attempt.errorCode : null
      });
    }

    const exports = await prisma.clinicalExport.findMany({
      where: { consultationId, organizationId },
      orderBy: { createdAt: "asc" }
    });
    const auditLogs = await prisma.auditLog.findMany({
      where: { consultationId, organizationId },
      orderBy: { createdAt: "asc" }
    });
    const exportIds = new Set(exports.map((item) => item.id));
    const metadataText = JSON.stringify([
      ...exports.map((item) => item.metadata),
      ...auditLogs.map((item) => item.metadata)
    ]);

    expect(exports).toHaveLength(attempts.length);
    expect(auditLogs).toHaveLength(attempts.length);
    expect(auditLogs.every((log) => typeof log.entityId === "string" && exportIds.has(log.entityId))).toBe(true);
    expect(exports.some((item) => item.status === "NOT_FOUND_STRUCTURED_DATA")).toBe(true);
    expect(exports.some((item) => item.status === "BLOCKED_REQUIRES_REVIEW")).toBe(true);
    expect(exports.some((item) => item.errorCode === "FHIR_PREVIEW_FAILED")).toBe(true);
    expect(metadataText).not.toContain("copy_to_esus_text");
    expect(metadataText).not.toContain("source_quote");
    expect(metadataText).not.toContain("Paciente relata");
    expect(metadataText).not.toContain("SOAP");
  });

  it("nao marca revisao critica como VALID mesmo com aceite legado", async () => {
    await expect(
      reviewStructuredData({
        session,
        consultationId: unsafeConsultationId,
        confirmed: true
      })
    ).rejects.toThrow("Conteudo clinico decisorio");

    const blockedRecord = await prisma.clinicalStructuredData.findUniqueOrThrow({
      where: { id: unsafeStructuredDataId }
    });

    expect(blockedRecord.validationStatus).not.toBe("VALID");
    expect(blockedRecord.physicianClinicalResponsibilityAccepted).toBe(false);

    await expect(
      reviewStructuredData({
        session,
        consultationId: unsafeConsultationId,
        confirmed: true,
        physicianClinicalResponsibilityAccepted: true
      })
    ).rejects.toThrow("Conteudo clinico decisorio");

    const acceptedRecord = await prisma.clinicalStructuredData.findUniqueOrThrow({
      where: { id: unsafeStructuredDataId }
    });
    const reviewAudit = await prisma.auditLog.findFirst({
      where: {
        consultationId: unsafeConsultationId,
        action: "STRUCTURED_DATA_REVIEWED"
      },
      orderBy: { createdAt: "desc" }
    });

    expect(acceptedRecord.reviewStatus).toBe("PHYSICIAN_REVIEW_REQUIRED");
    expect(acceptedRecord.validationStatus).not.toBe("VALID");
    expect(acceptedRecord.physicianClinicalResponsibilityAccepted).toBe(false);
    expect(acceptedRecord.clinicalResponsibilityAttestationVersion).toBeNull();
    expect(acceptedRecord.clinicalResponsibilityAttestedById).toBeNull();
    expect(reviewAudit).toBeNull();
  });
});

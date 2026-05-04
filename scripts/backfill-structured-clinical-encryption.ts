import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";
import { Prisma, PrismaClient } from "../src/generated/prisma/client.ts";
import {
  CLINICAL_STRUCTURED_SCHEMA_VERSION,
  clinicalStructuredDataSchema,
  type ClinicalStructuredData
} from "../src/lib/clinical-structured/schemas/clinical-structured.schema.ts";
import {
  assertNoSensitiveClinicalDataInPersistedJson,
  buildRequiresRegenerationSummary,
  containsSensitiveClinicalDataInPersistedJson
} from "../src/lib/security/persisted-json-safety.ts";

const ENCRYPTION_VERSION = "aes-256-gcm:v1";
const ENCRYPTION_PREFIX = "enc:v1:";
const IV_LENGTH = 12;
const KEY_LENGTH = 32;

function createPrisma() {
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL
  });

  return new PrismaClient({ adapter });
}

function getSafeDatabaseInfo() {
  const rawUrl = process.env.DATABASE_URL || "";

  try {
    const parsed = new URL(rawUrl);

    return {
      host: parsed.hostname || "desconhecido",
      database: parsed.pathname.replace(/^\//, "") || "desconhecido"
    };
  } catch {
    return {
      host: "desconhecido",
      database: "desconhecido"
    };
  }
}

type LegacyStructuredRecord = {
  id: string;
  dataJson: Prisma.JsonValue;
  encryptedClinicalPayload: string | null;
  esusPreviewJson: Prisma.JsonValue | null;
  fhirPreviewJson: Prisma.JsonValue | null;
  validationStatus: "DRAFT" | "VALID" | "NEEDS_REVIEW" | "INVALID";
};

type BackfillUpdate =
  | {
      outcome: "skipped";
      data?: never;
    }
  | {
      outcome: "encrypted" | "minimized" | "requires_regeneration";
      data: Prisma.ClinicalStructuredDataUpdateInput;
    };

function getBackfillEncryptionKey() {
  const configuredKey = process.env.ENCRYPTION_KEY || process.env.DATA_ENCRYPTION_KEY || "";

  if (configuredKey) {
    const key = Buffer.from(configuredKey, "base64");

    if (key.length !== KEY_LENGTH) {
      throw new Error("ENCRYPTION_KEY/DATA_ENCRYPTION_KEY deve conter 32 bytes em base64.");
    }

    return key;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("ENCRYPTION_KEY ou DATA_ENCRYPTION_KEY obrigatoria em producao.");
  }

  const fallback = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || "dev-only-insecure-fallback";
  return createHash("sha256").update(fallback).digest();
}

function encryptBackfillText(value: string) {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv("aes-256-gcm", getBackfillEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `${ENCRYPTION_PREFIX}${iv.toString("base64url")}:${tag.toString("base64url")}:${ciphertext.toString("base64url")}`;
}

function encryptBackfillJson(payload: unknown) {
  const encryptedPayload = JSON.stringify({
    encryptionVersion: ENCRYPTION_VERSION,
    ciphertext: encryptBackfillText(JSON.stringify(payload))
  });

  if (!encryptedPayload.includes(ENCRYPTION_PREFIX)) {
    throw new Error("Payload criptografado invalido.");
  }

  return encryptedPayload;
}

function publicBackfillSummary(data: ClinicalStructuredData): Prisma.InputJsonValue {
  return assertNoSensitiveClinicalDataInPersistedJson({
    schema_version: data.schema_version || CLINICAL_STRUCTURED_SCHEMA_VERSION,
    document_type: data.document_type,
    clinical_payload_status: "encrypted",
    requires_regeneration: false,
    review: {
      ai_generated: data.review.ai_generated,
      requires_physician_review: data.review.requires_physician_review,
      reviewed_by_physician: data.review.reviewed_by_physician,
      reviewed_at: data.review.reviewed_at
    },
    consultation: {
      consultation_id: data.consultation.consultation_id,
      date: data.consultation.date,
      specialty: data.consultation.specialty
    },
    counts: {
      red_flags: data.risk_and_safety.red_flags.length,
      missing_data: data.risk_and_safety.missing_data.length,
      low_confidence_items: data.risk_and_safety.low_confidence_items.length
    },
    metadata: {
      language: data.metadata.language,
      ai_model: data.metadata.ai_model,
      prompt_version: data.metadata.prompt_version,
      generated_at: data.metadata.generated_at
    },
    migrated_at: new Date().toISOString()
  } as Prisma.InputJsonValue, "ClinicalStructuredData.dataJson");
}

function publicEncryptedPayloadPresentSummary(): Prisma.InputJsonValue {
  return assertNoSensitiveClinicalDataInPersistedJson({
    schema_version: CLINICAL_STRUCTURED_SCHEMA_VERSION,
    clinical_payload_status: "encrypted",
    requires_regeneration: false,
    reason: "historical_cleartext_minimized_existing_encrypted_payload",
    migrated_at: new Date().toISOString()
  } as Prisma.InputJsonValue, "ClinicalStructuredData.dataJson");
}

function publicClearedSummary(reason: string): Prisma.InputJsonValue {
  return assertNoSensitiveClinicalDataInPersistedJson({
    clinical_payload_status: "cleared",
    requires_regeneration: true,
    reason,
    migrated_at: new Date().toISOString()
  } as Prisma.InputJsonValue);
}

function publicEncryptedVersionSummary(): Prisma.InputJsonValue {
  return assertNoSensitiveClinicalDataInPersistedJson({
    clinical_payload_status: "encrypted",
    requires_regeneration: false,
    reason: "historical_version_cleartext_minimized_existing_encrypted_payload",
    migrated_at: new Date().toISOString()
  } as Prisma.InputJsonValue);
}

function shouldClearPreview(value: Prisma.JsonValue | null) {
  return value !== null && value !== undefined;
}

function mergePreviewClear(update: BackfillUpdate, record: LegacyStructuredRecord): BackfillUpdate {
  if (!shouldClearPreview(record.esusPreviewJson) && !shouldClearPreview(record.fhirPreviewJson)) {
    return update;
  }

  const previewClear = {
    esusPreviewJson: Prisma.DbNull,
    fhirPreviewJson: Prisma.DbNull
  } satisfies Prisma.ClinicalStructuredDataUpdateInput;

  if (update.outcome === "skipped") {
    return {
      outcome: "minimized",
      data: previewClear
    };
  }

  return {
    outcome: update.outcome,
    data: {
      ...update.data,
      ...previewClear
    }
  };
}

export function buildStructuredClinicalEncryptionBackfillUpdate(
  record: LegacyStructuredRecord
): BackfillUpdate {
  const hasSensitiveCleartext = containsSensitiveClinicalDataInPersistedJson(record.dataJson);

  if (!hasSensitiveCleartext) {
    return { outcome: "skipped" };
  }

  if (record.encryptedClinicalPayload) {
    const summary = publicEncryptedPayloadPresentSummary();
    return {
      outcome: "minimized",
      data: {
        dataJson: summary,
        publicSummaryJson: summary
      }
    };
  }

  const parsed = clinicalStructuredDataSchema.safeParse(record.dataJson);

  if (!parsed.success) {
    const summary = buildRequiresRegenerationSummary("historical_cleartext_failed_schema_validation");
    return {
      outcome: "requires_regeneration",
      data: {
        dataJson: summary,
        publicSummaryJson: summary,
        validationStatus: "NEEDS_REVIEW"
      }
    };
  }

  try {
    const encryptedPayload = encryptBackfillJson(parsed.data);
    const summary = publicBackfillSummary(parsed.data);

    return {
      outcome: "encrypted",
      data: {
        dataJson: summary,
        publicSummaryJson: summary,
        encryptedClinicalPayload: encryptedPayload,
        encryptionVersion: ENCRYPTION_VERSION
      }
    };
  } catch {
    const summary = buildRequiresRegenerationSummary("historical_cleartext_encryption_failed");
    return {
      outcome: "requires_regeneration",
      data: {
        dataJson: summary,
        publicSummaryJson: summary,
        validationStatus: "NEEDS_REVIEW"
      }
    };
  }
}

export async function runStructuredClinicalEncryptionBackfill() {
  const prisma = createPrisma();
  const report = {
    database: getSafeDatabaseInfo(),
    totalAvaliados: 0,
    criptografados: 0,
    minimizados: 0,
    previewsLimpos: 0,
    versoesMinimizadas: 0,
    exportsMetadataLimpos: 0,
    auditLogsMetadataLimpos: 0,
    marcadosParaRegeneracao: 0,
    ignorados: 0,
    falhas: 0
  };

  try {
    const records = await prisma.clinicalStructuredData.findMany({
      select: {
        id: true,
        dataJson: true,
        encryptedClinicalPayload: true,
        esusPreviewJson: true,
        fhirPreviewJson: true,
        validationStatus: true
      }
    });

    for (const record of records) {
      report.totalAvaliados += 1;

      let update: BackfillUpdate;
      try {
        update = mergePreviewClear(
          buildStructuredClinicalEncryptionBackfillUpdate(record),
          record
        );
      } catch {
        report.falhas += 1;
        continue;
      }

      if (update.outcome === "skipped") {
        report.ignorados += 1;
        continue;
      }

      const previewWasCleared = shouldClearPreview(record.esusPreviewJson) || shouldClearPreview(record.fhirPreviewJson);

      try {
        await prisma.clinicalStructuredData.update({
          where: { id: record.id },
          data: update.data
        });
      } catch {
        report.falhas += 1;
        continue;
      }

      if (update.outcome === "encrypted") report.criptografados += 1;
      if (update.outcome === "minimized") report.minimizados += 1;
      if (update.outcome === "requires_regeneration") report.marcadosParaRegeneracao += 1;
      if (previewWasCleared) report.previewsLimpos += 1;
    }

    const versions = await prisma.clinicalStructuredDataVersion.findMany({
      select: {
        id: true,
        dataJson: true,
        encryptedDataJson: true
      }
    });

    for (const version of versions) {
      if (!containsSensitiveClinicalDataInPersistedJson(version.dataJson)) continue;

      try {
        await prisma.clinicalStructuredDataVersion.update({
          where: { id: version.id },
          data: {
            dataJson: version.encryptedDataJson
              ? publicEncryptedVersionSummary()
              : buildRequiresRegenerationSummary("historical_version_cleartext_cleared_by_backfill")
          }
        });
        report.versoesMinimizadas += 1;
      } catch {
        report.falhas += 1;
      }
    }

    const exports = await prisma.clinicalExport.findMany({
      select: {
        id: true,
        metadata: true
      }
    });

    for (const exportRecord of exports) {
      if (!containsSensitiveClinicalDataInPersistedJson(exportRecord.metadata)) continue;

      try {
        await prisma.clinicalExport.update({
          where: { id: exportRecord.id },
          data: {
            metadata: publicClearedSummary("historical_export_metadata_cleartext_cleared_by_backfill")
          }
        });
        report.exportsMetadataLimpos += 1;
      } catch {
        report.falhas += 1;
      }
    }

    const auditLogs = await prisma.auditLog.findMany({
      select: {
        id: true,
        metadata: true
      }
    });

    for (const auditLog of auditLogs) {
      if (!containsSensitiveClinicalDataInPersistedJson(auditLog.metadata)) continue;

      try {
        await prisma.auditLog.update({
          where: { id: auditLog.id },
          data: {
            metadata: publicClearedSummary("historical_audit_metadata_cleartext_cleared_by_backfill")
          }
        });
        report.auditLogsMetadataLimpos += 1;
      } catch {
        report.falhas += 1;
      }
    }
  } finally {
    await prisma.$disconnect();
  }

  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runStructuredClinicalEncryptionBackfill()
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
    })
    .catch(() => {
      console.error("Falha ao executar backfill de criptografia estruturada.");
      process.exitCode = 1;
    })
}

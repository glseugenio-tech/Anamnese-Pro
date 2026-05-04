import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { pathToFileURL } from "node:url";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { containsSensitiveClinicalDataInPersistedJson } from "../src/lib/security/persisted-json-safety.ts";

export type CleartextClinicalJsonFinding = {
  entityType: string;
  id: string;
  field: string;
};

type FieldRecord = {
  entityType: string;
  id: string;
  fields: Record<string, unknown>;
};

function createPrisma() {
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL
  });

  return new PrismaClient({ adapter });
}

export function getSafeDatabaseInfo() {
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

export function inspectPersistedClinicalJsonRecords(records: FieldRecord[]) {
  const findings: CleartextClinicalJsonFinding[] = [];

  for (const record of records) {
    for (const [field, value] of Object.entries(record.fields)) {
      if (value == null) continue;
      if (!containsSensitiveClinicalDataInPersistedJson(value)) continue;

      findings.push({
        entityType: record.entityType,
        id: record.id,
        field
      });
    }
  }

  return findings;
}

export async function verifyNoCleartextClinicalJson() {
  const prisma = createPrisma();
  try {
    const structuredData = await prisma.clinicalStructuredData.findMany({
      select: {
        id: true,
        dataJson: true,
        publicSummaryJson: true,
        esusPreviewJson: true,
        fhirPreviewJson: true
      }
    });
    const structuredVersions = await prisma.clinicalStructuredDataVersion.findMany({
      select: {
        id: true,
        dataJson: true
      }
    });
    const exports = await prisma.clinicalExport.findMany({
      select: {
        id: true,
        metadata: true
      }
    });
    const auditLogs = await prisma.auditLog.findMany({
      select: {
        id: true,
        metadata: true
      }
    });

    return inspectPersistedClinicalJsonRecords([
      ...structuredData.map((record) => ({
        entityType: "ClinicalStructuredData",
        id: record.id,
        fields: {
          dataJson: record.dataJson,
          publicSummaryJson: record.publicSummaryJson,
          esusPreviewJson: record.esusPreviewJson,
          fhirPreviewJson: record.fhirPreviewJson
        }
      })),
      ...structuredVersions.map((record) => ({
        entityType: "ClinicalStructuredDataVersion",
        id: record.id,
        fields: {
          dataJson: record.dataJson
        }
      })),
      ...exports.map((record) => ({
        entityType: "ClinicalExport",
        id: record.id,
        fields: {
          metadata: record.metadata
        }
      })),
      ...auditLogs.map((record) => ({
        entityType: "AuditLog",
        id: record.id,
        fields: {
          metadata: record.metadata
        }
      }))
    ]);
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  verifyNoCleartextClinicalJson()
    .then((findings) => {
      if (findings.length > 0) {
        console.error(JSON.stringify({ status: "failed", database: getSafeDatabaseInfo(), findings }, null, 2));
        process.exitCode = 1;
        return;
      }

      console.log(JSON.stringify({ status: "ok", database: getSafeDatabaseInfo(), findings: [] }, null, 2));
    })
    .catch(() => {
      console.error("Falha ao verificar JSON clinico persistido.");
      process.exitCode = 1;
    })
}

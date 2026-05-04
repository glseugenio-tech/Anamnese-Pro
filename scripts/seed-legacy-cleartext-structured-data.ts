import "dotenv/config";

import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "../src/generated/prisma/client.ts";

const ENCRYPTION_VERSION = "aes-256-gcm:v1";
const ENCRYPTION_PREFIX = "enc:v1:";
const IV_LENGTH = 12;
const KEY_LENGTH = 32;

function abort(message: string): never {
  console.error(message);
  process.exit(1);
}

function assertSafeSeedEnvironment() {
  const databaseUrl = process.env.DATABASE_URL || "";
  const nodeEnv = process.env.NODE_ENV || "";
  const normalizedUrl = databaseUrl.toLowerCase();

  if (nodeEnv === "production") {
    abort("Seed legado abortado: NODE_ENV=production.");
  }

  if (!databaseUrl) {
    abort("Seed legado abortado: DATABASE_URL ausente.");
  }

  const looksStagingOrLocal =
    normalizedUrl.includes("staging") ||
    normalizedUrl.includes("localhost") ||
    normalizedUrl.includes("127.0.0.1") ||
    normalizedUrl.includes("@postgres:");

  const looksProduction =
    normalizedUrl.includes("prod") ||
    normalizedUrl.includes("production") ||
    normalizedUrl.includes("render.com") ||
    normalizedUrl.includes("railway.app") ||
    normalizedUrl.includes("supabase.co") ||
    normalizedUrl.includes("amazonaws.com") ||
    normalizedUrl.includes("azure.com") ||
    normalizedUrl.includes("neon.tech");

  if (looksProduction || !looksStagingOrLocal) {
    abort("Seed legado abortado: DATABASE_URL nao parece staging/local seguro.");
  }
}

function getEncryptionKey() {
  const configuredKey = process.env.ENCRYPTION_KEY || process.env.DATA_ENCRYPTION_KEY || "";

  if (configuredKey) {
    const key = Buffer.from(configuredKey, "base64");

    if (key.length !== KEY_LENGTH) {
      abort("Seed legado abortado: ENCRYPTION_KEY/DATA_ENCRYPTION_KEY deve conter 32 bytes em base64.");
    }

    return key;
  }

  if ((process.env.NODE_ENV || "") === "production") {
    abort("Seed legado abortado: chave de criptografia ausente em ambiente de producao.");
  }

  const fallback = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || "staging-legacy-seed-only";
  return createHash("sha256").update(fallback).digest();
}

function encryptText(value: string) {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `${ENCRYPTION_PREFIX}${iv.toString("base64url")}:${tag.toString("base64url")}:${ciphertext.toString("base64url")}`;
}

function encryptJson(payload: unknown) {
  return JSON.stringify({
    encryptionVersion: ENCRYPTION_VERSION,
    ciphertext: encryptText(JSON.stringify(payload))
  });
}

function createPrisma() {
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL
  });

  return new PrismaClient({ adapter });
}

function fullLegacyClinicalJson(consultationId: string) {
  return {
    schema_version: "clinical_structured_v1",
    document_type: "anamnese_ai_assisted",
    patient: {
      name: "Paciente Ficticio Legado",
      cpf: "00000000000"
    },
    clinical_data: {
      history_present_illness: {
        summary: "HDA ficticia em claro para teste de backfill.",
        timeline: [
          {
            event: "sintoma ficticio relatado",
            source_quote: "trecho ficticio de origem"
          }
        ]
      },
      symptoms: {
        positive: [
          {
            name: "sintoma ficticio",
            source_quote: "paciente ficticio relata sintoma"
          }
        ]
      },
      medications: [
        {
          name: "medicamento ficticio",
          source_quote: "uso ficticio de medicamento"
        }
      ],
      allergies: [
        {
          substance: "alergia ficticia",
          source_quote: "alergia ficticia relatada"
        }
      ],
      past_medical_history: ["antecedente ficticio em claro"]
    },
    soap: {
      S: "Subjetivo ficticio em claro.",
      O: "Objetivo ficticio em claro.",
      A: "Avaliacao ficticia em claro.",
      P: "Plano ficticio em claro."
    },
    export_texts: {
      copy_to_esus_text: "QUEIXA PRINCIPAL:\nQueixa ficticia.\n\nHISTORIA DA DOENCA ATUAL:\nTexto ficticio.",
      txt_text: "TXT ficticio em claro.",
      short_summary: "Resumo ficticio em claro."
    },
    metadata: {
      consultation_id: consultationId,
      seeded_for: "legacy_cleartext_backfill_test"
    }
  } satisfies Prisma.InputJsonObject;
}

function portugueseFreeTextJson() {
  return {
    bloco_legado: [
      "QUEIXA PRINCIPAL: queixa ficticia em claro",
      "HISTÓRIA DA DOENÇA ATUAL: narrativa ficticia em claro",
      "SINTOMAS: sintoma ficticio",
      "MEDICAMENTOS: medicamento ficticio",
      "ALERGIAS: alergia ficticia",
      "ANTECEDENTES: antecedente ficticio"
    ].join("\n")
  } satisfies Prisma.InputJsonObject;
}

function versionCleartextJson() {
  return {
    soap: {
      S: "Subjetivo legado ficticio.",
      O: "Objetivo legado ficticio.",
      A: "Avaliacao legado ficticio.",
      P: "Plano legado ficticio."
    },
    source_quote: "trecho ficticio de origem para versao legada"
  } satisfies Prisma.InputJsonObject;
}

function previewCleartextJson() {
  return {
    mapped_fields: {
      evolucao: "Texto clinico ficticio antigo em claro para preview.",
      subjetivo: "SOAP S ficticio em claro.",
      objetivo: "SOAP O ficticio em claro.",
      avaliacao: "SOAP A ficticio em claro.",
      plano: "SOAP P ficticio em claro.",
      source_quote: "trecho ficticio de origem no preview"
    }
  } satisfies Prisma.InputJsonObject;
}

async function main() {
  assertSafeSeedEnvironment();

  const prisma = createPrisma();
  const runId = `legacy-cleartext-${Date.now()}`;
  const organizationId = `${runId}-org`;
  const doctorId = `${runId}-doctor`;
  const patientId = `${runId}-patient`;
  const created = {
    users: 0,
    consultations: 0,
    legacyStructuredRecords: 0,
    versions: 0,
    exports: 0,
    auditLogs: 0
  };

  try {
    await prisma.organization.create({
      data: {
        id: organizationId,
        name: "Organizacao Ficticia Staging",
        slug: `${runId}-org`
      }
    });

    await prisma.user.create({
      data: {
        id: doctorId,
        organizationId,
        name: "Dra. Ficticia Staging",
        email: `${runId}@example.test`,
        passwordHash: "fake-password-hash-for-staging-seed",
        role: "DOCTOR"
      }
    });
    created.users += 1;

    await prisma.patient.create({
      data: {
        id: patientId,
        organizationId,
        doctorId,
        name: "Paciente Ficticio Staging",
        age: "42",
        sex: "NOT_INFORMED"
      }
    });

    const consultations = [];

    for (let index = 1; index <= 5; index += 1) {
      const consultation = await prisma.consultation.create({
        data: {
          id: `${runId}-consultation-${index}`,
          organizationId,
          doctorId,
          patientId,
          patientName: `Paciente Ficticio ${index}`,
          patientAge: "42",
          patientSex: "NOT_INFORMED",
          chiefComplaint: `Queixa ficticia ${index}`,
          specialty: "clinica_medica",
          status: "NOTE_GENERATED",
          originalTranscript: `Transcricao ficticia legada ${index}.`,
          transcript: `Transcricao editavel ficticia legada ${index}.`,
          subjective: "Subjetivo ficticio.",
          objective: "Objetivo ficticio.",
          assessment: "Avaliacao ficticia.",
          plan: "Plano ficticio."
        }
      });
      consultations.push(consultation);
      created.consultations += 1;
    }

    const scenario1 = fullLegacyClinicalJson(consultations[0].id);
    const scenario2 = portugueseFreeTextJson();
    const scenario3 = { clinical_payload_status: "legacy_version_only" } satisfies Prisma.InputJsonObject;
    const scenario4 = { clinical_payload_status: "legacy_preview_cleartext" } satisfies Prisma.InputJsonObject;
    const scenario5 = { clinical_payload_status: "legacy_export_audit_cleartext" } satisfies Prisma.InputJsonObject;

    const structuredRecords = await Promise.all([
      prisma.clinicalStructuredData.create({
        data: {
          id: `${runId}-structured-1`,
          consultationId: consultations[0].id,
          patientId,
          doctorId,
          organizationId,
          schemaVersion: "clinical_structured_v1",
          dataJson: scenario1,
          publicSummaryJson: scenario1,
          encryptedClinicalPayload: encryptJson(scenario1),
          encryptionVersion: ENCRYPTION_VERSION,
          validationStatus: "NEEDS_REVIEW",
          reviewStatus: "PHYSICIAN_REVIEW_REQUIRED"
        }
      }),
      prisma.clinicalStructuredData.create({
        data: {
          id: `${runId}-structured-2`,
          consultationId: consultations[1].id,
          patientId,
          doctorId,
          organizationId,
          schemaVersion: "clinical_structured_v1",
          dataJson: scenario2,
          publicSummaryJson: scenario2,
          encryptedClinicalPayload: null,
          encryptionVersion: null,
          validationStatus: "NEEDS_REVIEW",
          reviewStatus: "PHYSICIAN_REVIEW_REQUIRED"
        }
      }),
      prisma.clinicalStructuredData.create({
        data: {
          id: `${runId}-structured-3`,
          consultationId: consultations[2].id,
          patientId,
          doctorId,
          organizationId,
          schemaVersion: "clinical_structured_v1",
          dataJson: scenario3,
          publicSummaryJson: scenario3,
          encryptedClinicalPayload: null,
          encryptionVersion: null,
          validationStatus: "NEEDS_REVIEW",
          reviewStatus: "PHYSICIAN_REVIEW_REQUIRED"
        }
      }),
      prisma.clinicalStructuredData.create({
        data: {
          id: `${runId}-structured-4`,
          consultationId: consultations[3].id,
          patientId,
          doctorId,
          organizationId,
          schemaVersion: "clinical_structured_v1",
          dataJson: scenario4,
          publicSummaryJson: scenario4,
          encryptedClinicalPayload: encryptJson(scenario4),
          encryptionVersion: ENCRYPTION_VERSION,
          esusPreviewJson: previewCleartextJson(),
          fhirPreviewJson: previewCleartextJson(),
          validationStatus: "NEEDS_REVIEW",
          reviewStatus: "PHYSICIAN_REVIEW_REQUIRED"
        }
      }),
      prisma.clinicalStructuredData.create({
        data: {
          id: `${runId}-structured-5`,
          consultationId: consultations[4].id,
          patientId,
          doctorId,
          organizationId,
          schemaVersion: "clinical_structured_v1",
          dataJson: scenario5,
          publicSummaryJson: scenario5,
          encryptedClinicalPayload: null,
          encryptionVersion: null,
          validationStatus: "NEEDS_REVIEW",
          reviewStatus: "PHYSICIAN_REVIEW_REQUIRED"
        }
      })
    ]);
    created.legacyStructuredRecords += structuredRecords.length;

    await prisma.clinicalStructuredDataVersion.create({
      data: {
        structuredDataId: structuredRecords[2].id,
        versionNumber: 1,
        dataJson: versionCleartextJson(),
        encryptedDataJson: null,
        encryptionVersion: null,
        changedById: doctorId,
        changeReason: "versao legada ficticia para teste de cleartext"
      }
    });
    created.versions += 1;

    await prisma.clinicalExport.create({
      data: {
        consultationId: consultations[4].id,
        structuredDataId: structuredRecords[4].id,
        userId: doctorId,
        organizationId,
        exportType: "TXT",
        status: "EXPORTED_DRAFT",
        isDraft: true,
        reviewStatusAtExport: "PHYSICIAN_REVIEW_REQUIRED",
        metadata: {
          copy_to_esus_text: "QUEIXA PRINCIPAL: texto ficticio em metadata legado.",
          soap: {
            S: "Subjetivo ficticio em metadata.",
            O: "Objetivo ficticio em metadata.",
            A: "Avaliacao ficticia em metadata.",
            P: "Plano ficticio em metadata."
          },
          source_quote: "trecho ficticio de origem em metadata"
        }
      }
    });
    created.exports += 1;

    await prisma.auditLog.create({
      data: {
        action: "EXPORT_TXT_DRAFT",
        organizationId,
        userId: doctorId,
        doctorId,
        consultationId: consultations[4].id,
        entityType: "ClinicalExport",
        entityId: `${runId}-legacy-audit-target`,
        metadata: {
          copy_to_esus_text: "HISTORIA DA DOENCA ATUAL: texto ficticio em audit log.",
          source_quote: "trecho ficticio em audit log",
          medicamentos: "medicamento ficticio"
        }
      }
    });
    created.auditLogs += 1;

    console.log(JSON.stringify({
      usuariosCriados: created.users,
      consultasCriadas: created.consultations,
      registrosLegadosCriados: created.legacyStructuredRecords,
      versoesCriadas: created.versions,
      exportsLogsCriados: created.exports + created.auditLogs
    }, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : "erro desconhecido";
  abort(`Seed legado abortado por falha inesperada: ${message}`);
});

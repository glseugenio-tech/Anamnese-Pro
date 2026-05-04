import "dotenv/config";

import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";

const PREFIX = "enc:v1:";
const IV_LENGTH = 12;
const KEY_LENGTH = 32;

function getRequiredEnv(name: string) {
  const value = process.env[name];

  if (!value) {
    throw new Error(`${name} nao configurada.`);
  }

  return value;
}

function getEncryptionKey() {
  const configuredKey = process.env.DATA_ENCRYPTION_KEY || process.env.ENCRYPTION_KEY;

  if (configuredKey) {
    const key = Buffer.from(configuredKey, "base64");

    if (key.length !== KEY_LENGTH) {
      throw new Error("ENCRYPTION_KEY/DATA_ENCRYPTION_KEY deve conter 32 bytes em base64.");
    }

    return key;
  }

  const fallback = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;

  if (!fallback) {
    throw new Error("AUTH_SECRET/NEXTAUTH_SECRET obrigatorio para fallback de retencao.");
  }

  return createHash("sha256").update(fallback).digest();
}

function encryptText(value: string) {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `${PREFIX}${iv.toString("base64url")}:${tag.toString("base64url")}:${ciphertext.toString("base64url")}`;
}

const adapter = new PrismaPg({
  connectionString: getRequiredEnv("DATABASE_URL")
});
const prisma = new PrismaClient({ adapter });
const dryRun = process.argv.includes("--dry-run");

async function main() {
  const now = new Date();
  const redacted = encryptText("nao informado");

  const transcriptExpired = await prisma.consultation.findMany({
    where: {
      deletedAt: null,
      transcriptRetentionUntil: {
        lte: now
      }
    },
    select: {
      id: true,
      organizationId: true,
      doctorId: true
    }
  });

  for (const consultation of transcriptExpired) {
    if (!dryRun) {
      await prisma.$transaction([
        prisma.consultation.update({
          where: { id: consultation.id },
          data: {
            originalTranscript: redacted,
            transcript: redacted,
            transcriptRetentionUntil: null
          }
        }),
        prisma.transcript.updateMany({
          where: { consultationId: consultation.id },
          data: {
            originalText: redacted,
            editedText: redacted
          }
        }),
        prisma.clinicalPipelineRun.updateMany({
          where: { consultationId: consultation.id },
          data: {
            transcriptRaw: redacted,
            transcriptClean: redacted,
            speakerSegments: encryptText("[]")
          }
        }),
        prisma.auditLog.create({
          data: {
            action: "RETENTION_APPLIED",
            organizationId: consultation.organizationId,
            userId: consultation.doctorId,
            doctorId: consultation.doctorId,
            consultationId: consultation.id,
            entityType: "Consultation",
            entityId: consultation.id,
            metadata: { field: "transcript" }
          }
        })
      ]);
    }
  }

  const audioExpired = await prisma.consultation.findMany({
    where: {
      deletedAt: null,
      audioRetentionUntil: {
        lte: now
      },
      audioDeletedAt: null
    },
    select: {
      id: true,
      organizationId: true,
      doctorId: true
    }
  });

  for (const consultation of audioExpired) {
    if (!dryRun) {
      await prisma.$transaction([
        prisma.consultation.update({
          where: { id: consultation.id },
          data: {
            audioStored: false,
            audioDeletedAt: now,
            audioRetentionUntil: null
          }
        }),
        prisma.audioFile.updateMany({
          where: { consultationId: consultation.id },
          data: {
            stored: false,
            retainedUntil: null
          }
        }),
        prisma.auditLog.create({
          data: {
            action: "RETENTION_APPLIED",
            organizationId: consultation.organizationId,
            userId: consultation.doctorId,
            doctorId: consultation.doctorId,
            consultationId: consultation.id,
            entityType: "AudioFile",
            entityId: consultation.id,
            metadata: { field: "audio" }
          }
        })
      ]);
    }
  }

  console.log(
    JSON.stringify({
      dryRun,
      transcriptRedacted: transcriptExpired.length,
      audioRedacted: audioExpired.length
    })
  );
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : "Falha ao aplicar retencao.");
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- Backfill a default organization for the current local/demo installation.
INSERT INTO "Organization" ("id", "name", "slug")
VALUES ('org_anamnese_ia_pro_demo', 'Anamnese IA Pro', 'anamnese-ia-pro')
ON CONFLICT ("id") DO NOTHING;

-- AlterTable: add nullable first, backfill, then enforce NOT NULL where clinical isolation requires it.
ALTER TABLE "User" ADD COLUMN "organizationId" TEXT;
UPDATE "User" SET "organizationId" = 'org_anamnese_ia_pro_demo' WHERE "organizationId" IS NULL;
ALTER TABLE "User" ALTER COLUMN "organizationId" SET NOT NULL;

ALTER TABLE "Consultation" ADD COLUMN "organizationId" TEXT;
UPDATE "Consultation"
SET "organizationId" = COALESCE(
    (SELECT "organizationId" FROM "User" WHERE "User"."id" = "Consultation"."doctorId"),
    'org_anamnese_ia_pro_demo'
)
WHERE "organizationId" IS NULL;
ALTER TABLE "Consultation" ALTER COLUMN "organizationId" SET NOT NULL;

ALTER TABLE "PatientConsent" ADD COLUMN "organizationId" TEXT;
UPDATE "PatientConsent"
SET "organizationId" = COALESCE(
    (SELECT "organizationId" FROM "Consultation" WHERE "Consultation"."id" = "PatientConsent"."consultationId"),
    (SELECT "organizationId" FROM "User" WHERE "User"."id" = "PatientConsent"."doctorId"),
    'org_anamnese_ia_pro_demo'
)
WHERE "organizationId" IS NULL;
ALTER TABLE "PatientConsent" ALTER COLUMN "organizationId" SET NOT NULL;

ALTER TABLE "PrivacySettings" ADD COLUMN "organizationId" TEXT;
UPDATE "PrivacySettings"
SET "organizationId" = COALESCE(
    (SELECT "organizationId" FROM "User" WHERE "User"."id" = "PrivacySettings"."doctorId"),
    'org_anamnese_ia_pro_demo'
)
WHERE "organizationId" IS NULL;
ALTER TABLE "PrivacySettings" ALTER COLUMN "organizationId" SET NOT NULL;

ALTER TABLE "AuditLog" ADD COLUMN "organizationId" TEXT;
UPDATE "AuditLog"
SET "organizationId" = COALESCE(
    (SELECT "organizationId" FROM "Consultation" WHERE "Consultation"."id" = "AuditLog"."consultationId"),
    (SELECT "organizationId" FROM "User" WHERE "User"."id" = "AuditLog"."doctorId")
)
WHERE "organizationId" IS NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Organization_slug_key" ON "Organization"("slug");
CREATE INDEX "AuditLog_organizationId_createdAt_idx" ON "AuditLog"("organizationId", "createdAt");
CREATE INDEX "Consultation_organizationId_updatedAt_idx" ON "Consultation"("organizationId", "updatedAt");
CREATE INDEX "PatientConsent_organizationId_acceptedAt_idx" ON "PatientConsent"("organizationId", "acceptedAt");
CREATE INDEX "PrivacySettings_organizationId_idx" ON "PrivacySettings"("organizationId");
CREATE INDEX "User_organizationId_idx" ON "User"("organizationId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Consultation" ADD CONSTRAINT "Consultation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PatientConsent" ADD CONSTRAINT "PatientConsent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PrivacySettings" ADD CONSTRAINT "PrivacySettings_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

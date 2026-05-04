-- Remove clinical preview payloads persisted in clear text and add explicit audit/safety state.
ALTER TYPE "ClinicalExportStatus" ADD VALUE IF NOT EXISTS 'NOT_FOUND_STRUCTURED_DATA';

ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'ESUS_PREVIEW_DRAFT';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'ESUS_PREVIEW_FINAL';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'FHIR_PREVIEW_DRAFT';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'FHIR_PREVIEW_FINAL';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'PREVIEW_FAILED';

ALTER TABLE "ClinicalStructuredData"
  ADD COLUMN IF NOT EXISTS "physicianClinicalResponsibilityAccepted" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "clinicalResponsibilityAttestedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "clinicalResponsibilityAttestedById" TEXT;

UPDATE "ClinicalStructuredData"
SET "esusPreviewJson" = NULL,
    "fhirPreviewJson" = NULL
WHERE "esusPreviewJson" IS NOT NULL
   OR "fhirPreviewJson" IS NOT NULL;

UPDATE "ClinicalStructuredDataVersion" AS v
SET "dataJson" = jsonb_build_object(
  'schema_version', COALESCE(d."schemaVersion", 'clinical_structured_v1'),
  'structuredDataId', v."structuredDataId",
  'versionNumber', v."versionNumber",
  'clinical_payload', '[encrypted]',
  'migrated_preview_plaintext_cleanup', true
)
FROM "ClinicalStructuredData" AS d
WHERE v."structuredDataId" = d."id";

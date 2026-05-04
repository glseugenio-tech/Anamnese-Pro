ALTER TABLE "ClinicalStructuredData"
ADD COLUMN IF NOT EXISTS "clinicalResponsibilityAttestationVersion" TEXT;

UPDATE "ClinicalStructuredData"
SET "esusPreviewJson" = NULL,
    "fhirPreviewJson" = NULL
WHERE "esusPreviewJson" IS NOT NULL
   OR "fhirPreviewJson" IS NOT NULL;

UPDATE "ClinicalStructuredData"
SET "dataJson" = jsonb_build_object(
      'clinical_payload_status', 'encrypted',
      'requires_regeneration', false,
      'reason', 'historical_cleartext_minimized_by_migration',
      'migrated_at', now()
    ),
    "publicSummaryJson" = jsonb_build_object(
      'clinical_payload_status', 'encrypted',
      'requires_regeneration', false,
      'reason', 'historical_cleartext_minimized_by_migration',
      'migrated_at', now()
    )
WHERE "encryptedClinicalPayload" IS NOT NULL
  AND "dataJson"::text ~* '(copy_to_esus_text|source_quote|"soap"|history_present_illness|symptoms|medications|allergies|past_medical_history|antecedentes|medicamentos|alergias|hist[oó]ria da doen[cç]a atual|transcri[cç][aã]o)';

UPDATE "ClinicalStructuredData"
SET "dataJson" = jsonb_build_object(
      'clinical_payload_status', 'requires_regeneration',
      'requires_regeneration', true,
      'reason', 'historical_cleartext_without_encrypted_payload_cleared_by_migration',
      'migrated_at', now()
    ),
    "publicSummaryJson" = jsonb_build_object(
      'clinical_payload_status', 'requires_regeneration',
      'requires_regeneration', true,
      'reason', 'historical_cleartext_without_encrypted_payload_cleared_by_migration',
      'migrated_at', now()
    ),
    "validationStatus" = 'NEEDS_REVIEW'
WHERE "encryptedClinicalPayload" IS NULL
  AND "dataJson"::text ~* '(copy_to_esus_text|source_quote|"soap"|history_present_illness|symptoms|medications|allergies|past_medical_history|antecedentes|medicamentos|alergias|hist[oó]ria da doen[cç]a atual|transcri[cç][aã]o)';

UPDATE "ClinicalStructuredDataVersion"
SET "dataJson" = jsonb_build_object(
      'clinical_payload_status', CASE
        WHEN "encryptedDataJson" IS NULL THEN 'requires_regeneration'
        ELSE 'encrypted'
      END,
      'requires_regeneration', "encryptedDataJson" IS NULL,
      'reason', 'historical_version_cleartext_minimized_by_migration',
      'migrated_at', now()
    )
WHERE "dataJson"::text ~* '(copy_to_esus_text|source_quote|"soap"|history_present_illness|symptoms|medications|allergies|past_medical_history|antecedentes|medicamentos|alergias|hist[oó]ria da doen[cç]a atual|transcri[cç][aã]o)';

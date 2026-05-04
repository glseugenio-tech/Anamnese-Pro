-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'EXPORT_TXT';
ALTER TYPE "AuditAction" ADD VALUE 'EXPORT_PDF';
ALTER TYPE "AuditAction" ADD VALUE 'EXPORT_JSON';
ALTER TYPE "AuditAction" ADD VALUE 'FHIR_PREVIEW_GENERATED';
ALTER TYPE "AuditAction" ADD VALUE 'COPY_TO_CLIPBOARD';

-- AlterTable
ALTER TABLE "Consultation" ADD COLUMN     "missingDataChecklist" JSONB,
ADD COLUMN     "specialty" TEXT NOT NULL DEFAULT 'clinica_medica',
ADD COLUMN     "suggestedQuestions" JSONB;

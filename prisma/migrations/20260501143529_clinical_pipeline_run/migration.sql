-- CreateTable
CREATE TABLE "ClinicalPipelineRun" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "consultationId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "transcriptRaw" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'nao informado',
    "durationSeconds" INTEGER NOT NULL DEFAULT 0,
    "speakerSegments" TEXT,
    "transcriptionConfidence" DOUBLE PRECISION,
    "transcriptClean" TEXT NOT NULL,
    "clinicalEntities" TEXT NOT NULL,
    "clinicalOrganization" TEXT NOT NULL,
    "soapNote" TEXT NOT NULL,
    "gaps" TEXT NOT NULL,
    "complementaryQuestions" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClinicalPipelineRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ClinicalPipelineRun_consultationId_key" ON "ClinicalPipelineRun"("consultationId");

-- CreateIndex
CREATE INDEX "ClinicalPipelineRun_organizationId_updatedAt_idx" ON "ClinicalPipelineRun"("organizationId", "updatedAt");

-- CreateIndex
CREATE INDEX "ClinicalPipelineRun_doctorId_updatedAt_idx" ON "ClinicalPipelineRun"("doctorId", "updatedAt");

-- AddForeignKey
ALTER TABLE "ClinicalPipelineRun" ADD CONSTRAINT "ClinicalPipelineRun_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalPipelineRun" ADD CONSTRAINT "ClinicalPipelineRun_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalPipelineRun" ADD CONSTRAINT "ClinicalPipelineRun_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

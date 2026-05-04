import "server-only";

import { Prisma } from "@/generated/prisma/client.ts";
import type {
  AuditAction,
  ClinicalExportStatus,
  ClinicalExportType
} from "@/generated/prisma/enums.ts";
import type { DoctorSession } from "@/lib/auth";
import { scopedConsultationWhere } from "@/lib/authorization";
import { clinicalTemplates, type ClinicalSpecialtyId } from "@/lib/clinical-templates";
import {
  assertSafeForDraftExport,
  assertSafeForFinalExport,
  validateStructuredClinicalSafety
} from "@/lib/clinical-safety/clinical-safety.guard";
import { decryptConsultation } from "@/lib/consultations";
import { decryptText } from "@/lib/encryption";
import {
  assertEncryptedPayloadFormat,
  decryptJson,
  ENCRYPTION_VERSION,
  encryptJson,
  serializeEncryptedPayload
} from "@/lib/security/encryption.service";
import { assertNoSensitiveClinicalDataInPersistedJson } from "@/lib/security/persisted-json-safety";
import { sanitizeAuditMetadata } from "@/lib/sensitive-data";
import { generateClinicalStructuredData } from "@/lib/ai/clinical-structured.service";
import {
  CLINICAL_STRUCTURED_SCHEMA_VERSION,
  clinicalStructuredDataSchema,
  type ClinicalStructuredData
} from "@/lib/clinical-structured/schemas/clinical-structured.schema";
import { buildEsusCopyTextExport } from "@/lib/export/esus-copy-text.exporter";
import { buildStructuredJsonExport } from "@/lib/export/structured-json.exporter";
import { buildStructuredPdfExport } from "@/lib/export/structured-pdf.exporter";
import { buildStructuredTxtExport } from "@/lib/export/structured-txt.exporter";
import { mapClinicalStructuredDataToEsusPreview } from "@/lib/integrations/esus/esus-preview.mapper";
import { mapClinicalStructuredDataToFhirPreview } from "@/lib/integrations/fhir/fhir-preview.mapper";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/services/audit.service";

export type StructuredExportFormat = "copy_text" | "txt" | "pdf" | "json" | "esus_preview" | "fhir_preview";

function auditMetadata(input: {
  consultationId: string;
  structuredDataId?: string | null;
  exportType?: string;
  schemaVersion?: string;
  reviewStatus?: string;
  status?: string;
  isDraft?: boolean;
  blockedReason?: string | null;
  errorCode?: string | null;
  physicianClinicalResponsibilityAccepted?: boolean | null;
  safetySeverity?: string | null;
  safetyFindingCount?: number | null;
  containsDefinitiveDiagnosis?: boolean | null;
  containsAutonomousPrescription?: boolean | null;
  containsRedFlags?: boolean | null;
}) {
  return {
    consultationId: input.consultationId,
    structuredDataId: input.structuredDataId ?? null,
    exportType: input.exportType ?? null,
    schemaVersion: input.schemaVersion ?? CLINICAL_STRUCTURED_SCHEMA_VERSION,
    reviewStatusAtExport: input.reviewStatus ?? null,
    status: input.status ?? null,
    isDraft: input.isDraft ?? null,
    blockedReason: input.blockedReason ?? null,
    errorCode: input.errorCode ?? null,
    physicianClinicalResponsibilityAccepted: input.physicianClinicalResponsibilityAccepted ?? null,
    safetySeverity: input.safetySeverity ?? null,
    safetyFindingCount: input.safetyFindingCount ?? null,
    containsDefinitiveDiagnosis: input.containsDefinitiveDiagnosis ?? null,
    containsAutonomousPrescription: input.containsAutonomousPrescription ?? null,
    containsRedFlags: input.containsRedFlags ?? null,
    timestamp: new Date().toISOString()
  };
}

function getIpAddress(request?: Request) {
  if (!request) return null;
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    null
  );
}

function validationStatusFor(data: ClinicalStructuredData): "VALID" | "NEEDS_REVIEW" {
  const hasNeedsReview =
    data.consultation.chief_complaint.needs_review ||
    data.risk_and_safety.low_confidence_items.length > 0 ||
    data.risk_and_safety.missing_data.length > 0;

  return hasNeedsReview ? "NEEDS_REVIEW" : "VALID";
}

function publicStructuredSummary(data: ClinicalStructuredData): Prisma.InputJsonValue {
  return assertNoSensitiveClinicalDataInPersistedJson({
    schema_version: data.schema_version,
    document_type: data.document_type,
    review: {
      ai_generated: data.review.ai_generated,
      requires_physician_review: data.review.requires_physician_review,
      reviewed_by_physician: data.review.reviewed_by_physician,
      reviewed_at: data.review.reviewed_at,
      clinical_responsibility_notice: "[minimized]"
    },
    patient: {
      name: data.patient.name === "não informado" ? "não informado" : "[minimized]",
      age: data.patient.age,
      sex: data.patient.sex,
      cpf: "não informado",
      cns: "não informado",
      phone: "não informado",
      birth_date: null
    },
    professional: {
      name: data.professional.name === "não informado" ? "não informado" : "[minimized]",
      council: data.professional.council,
      council_number: "não informado",
      specialty: data.professional.specialty
    },
    facility: {
      name: data.facility.name,
      cnes: "não informado",
      municipality: data.facility.municipality,
      state: data.facility.state
    },
    consultation: {
      consultation_id: data.consultation.consultation_id,
      date: data.consultation.date,
      setting: data.consultation.setting,
      type: data.consultation.type,
      specialty: data.consultation.specialty,
      complaint: {
        value_status: data.consultation.chief_complaint.value === "não informado" ? "not_informed" : "encrypted",
        confidence: data.consultation.chief_complaint.confidence,
        needs_review: data.consultation.chief_complaint.needs_review
      }
    },
    clinical_payload: "[encrypted]",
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
    }
  } as Prisma.InputJsonValue, "ClinicalStructuredData.publicSummaryJson");
}

function encryptedStructuredPayload(data: ClinicalStructuredData) {
  const serialized = serializeEncryptedPayload(encryptJson(data));
  assertEncryptedPayloadFormat(serialized, "encryptedClinicalPayload");
  return serialized;
}

export function buildStructuredDataStoragePayload(data: ClinicalStructuredData) {
  const publicSummary = publicStructuredSummary(data);
  assertNoSensitiveClinicalDataInPersistedJson(publicSummary, "ClinicalStructuredData.dataJson");
  const encryptedClinicalPayload = encryptedStructuredPayload(data);

  return {
    dataJson: publicSummary,
    publicSummaryJson: publicSummary,
    encryptedClinicalPayload,
    encryptionVersion: ENCRYPTION_VERSION,
    esusPreviewJson: Prisma.JsonNull,
    fhirPreviewJson: Prisma.JsonNull
  };
}

export function buildStructuredDataVersionStoragePayload(data: ClinicalStructuredData) {
  const publicSummary = publicStructuredSummary(data);
  assertNoSensitiveClinicalDataInPersistedJson(publicSummary, "ClinicalStructuredDataVersion.dataJson");
  const encryptedDataJson = encryptedStructuredPayload(data);

  return {
    dataJson: publicSummary,
    encryptedDataJson,
    encryptionVersion: ENCRYPTION_VERSION
  };
}

function allowedIdentifiersFromData(data: ClinicalStructuredData) {
  return {
    cpf: data.patient.cpf,
    cns: data.patient.cns,
    phone: data.patient.phone,
    birthDate: data.patient.birth_date,
    crm: data.professional.council_number,
    cnes: data.facility.cnes
  };
}

function getSpecialtyLabel(specialty: string | null | undefined) {
  const key = (specialty || "clinica_medica") as ClinicalSpecialtyId;
  return clinicalTemplates[key]?.label ?? "Clínica médica";
}

function parseStoredStructuredData(record: {
  dataJson: Prisma.JsonValue;
  encryptedClinicalPayload?: string | null;
}): ClinicalStructuredData {
  if (record.encryptedClinicalPayload) {
    assertEncryptedPayloadFormat(record.encryptedClinicalPayload, "encryptedClinicalPayload");
    return clinicalStructuredDataSchema.parse(
      decryptJson<unknown>(record.encryptedClinicalPayload)
    );
  }

  return clinicalStructuredDataSchema.parse(record.dataJson);
}

async function createVersion(input: {
  structuredDataId: string;
  data: ClinicalStructuredData;
  changedById: string;
  changeReason?: string | null;
}) {
  const storagePayload = buildStructuredDataVersionStoragePayload(input.data);
  const latest = await prisma.clinicalStructuredDataVersion.aggregate({
    where: { structuredDataId: input.structuredDataId },
    _max: { versionNumber: true }
  });

  await prisma.clinicalStructuredDataVersion.create({
    data: {
      structuredDataId: input.structuredDataId,
      versionNumber: (latest._max.versionNumber ?? 0) + 1,
      dataJson: storagePayload.dataJson,
      encryptedDataJson: storagePayload.encryptedDataJson,
      encryptionVersion: storagePayload.encryptionVersion,
      changedById: input.changedById,
      changeReason: input.changeReason || null
    }
  });
}

export async function loadConsultationForStructuredExport(session: DoctorSession, consultationId: string) {
  return prisma.consultation.findFirst({
    where: scopedConsultationWhere(session, { id: consultationId }),
    include: {
      consent: true,
      patientConsent: true,
      transcriptRecord: true,
      clinicalNote: true,
      clinicalPipelineRun: true,
      doctor: {
        include: {
          pilotOnboarding: true
        }
      },
      organization: {
        select: {
          id: true,
          name: true
        }
      },
      clinicalStructuredData: true
    }
  });
}

export function assertStructuredConsent(consultation: {
  consent?: { accepted: boolean } | null;
  patientConsent?: { accepted: boolean } | null;
}) {
  if (!consultation.consent?.accepted && !consultation.patientConsent?.accepted) {
    throw new Error("Consentimento aceito obrigatorio antes da exportacao estruturada.");
  }
}

export async function getStructuredDataForConsultation(
  session: DoctorSession,
  consultationId: string
) {
  const record = await prisma.clinicalStructuredData.findFirst({
    where: {
      consultationId,
      organizationId: session.user.organizationId,
      ...(session.user.role === "DOCTOR" ? { doctorId: session.user.id } : {})
    },
    orderBy: { updatedAt: "desc" }
  });

  if (!record) return null;

  return {
    record,
    data: parseStoredStructuredData(record)
  };
}

export async function consultationExistsForExportAttempt(
  session: DoctorSession,
  consultationId: string
) {
  const consultation = await prisma.consultation.findFirst({
    where: scopedConsultationWhere(session, { id: consultationId }),
    select: { id: true }
  });

  return Boolean(consultation);
}

export async function generateAndSaveStructuredData(input: {
  session: DoctorSession;
  consultationId: string;
  request?: Request;
  regenerate?: boolean;
}) {
  const consultation = await loadConsultationForStructuredExport(
    input.session,
    input.consultationId
  );

  if (!consultation) {
    throw new Error("Consulta nao encontrada.");
  }

  assertStructuredConsent(consultation);

  const decrypted = decryptConsultation(consultation);
  const specialtyLabel = getSpecialtyLabel(decrypted.specialty);
  const pilot = consultation.doctor.pilotOnboarding;
  const clinicalNote = consultation.clinicalNote;
  const pipelineRun = consultation.clinicalPipelineRun;
  const transcriptRecord = consultation.transcriptRecord;
  const patientCpf = decryptText(consultation.consent?.patientCpf) || "não informado";
  const noteInput = {
    subjective: decryptText(clinicalNote?.subjective) || decrypted.subjective,
    objective: decryptText(clinicalNote?.objective) || decrypted.objective,
    assessment: decryptText(clinicalNote?.assessment) || decrypted.assessment,
    plan: decryptText(clinicalNote?.plan) || decrypted.plan
  };

  let structuredData = await generateClinicalStructuredData({
    consultationId: consultation.id,
    consultationDate: consultation.createdAt,
    consultationSetting: "clínica",
    consultationType: "não informado",
    patient: {
      name: decrypted.patientName,
      age: decrypted.patientAge,
      sex: decrypted.patientSex,
      cpf: patientCpf
    },
    professional: {
      name: consultation.doctor.name,
      council: pilot?.crm ? "CRM" : "não informado",
      councilNumber: pilot?.crm || "não informado",
      specialty: pilot?.specialty || specialtyLabel
    },
    facility: {
      name: consultation.organization.name,
      cnes: "não informado",
      municipality: "não informado",
      state: "não informado"
    },
    specialty: specialtyLabel,
    chiefComplaint: decrypted.chiefComplaint,
    transcriptRaw:
      decryptText(transcriptRecord?.originalText) ||
      decryptText(pipelineRun?.transcriptRaw) ||
      decrypted.originalTranscript ||
      decrypted.transcript,
    transcriptClean:
      decryptText(pipelineRun?.transcriptClean) ||
      decryptText(transcriptRecord?.editedText) ||
      decrypted.transcript,
    clinicalNote: noteInput,
    template: clinicalTemplates[(decrypted.specialty || "clinica_medica") as ClinicalSpecialtyId] ?? null,
    sourceTranscriptId: transcriptRecord?.id ?? "não informado",
    sourceClinicalNoteId: clinicalNote?.id ?? "não informado"
  });

  const safety = validateStructuredClinicalSafety(structuredData, {
    reviewedByPhysician: false,
    allowedIdentifiers: {
      cpf: patientCpf,
      crm: pilot?.crm || "não informado",
      cnes: "não informado"
    }
  });
  structuredData = clinicalStructuredDataSchema.parse(safety.sanitizedData);

  const validationStatus = safety.blocked
    ? "INVALID"
    : safety.findings.length
      ? "NEEDS_REVIEW"
      : validationStatusFor(structuredData);
  const existing = consultation.clinicalStructuredData;

  let record;

  if (existing) {
    const storagePayload = buildStructuredDataStoragePayload(structuredData);
    record = await prisma.clinicalStructuredData.update({
      where: { id: existing.id },
      data: {
        patientId: consultation.patientId,
        sourceTranscriptId: transcriptRecord?.id ?? null,
        sourceClinicalNoteId: clinicalNote?.id ?? null,
        ...storagePayload,
        validationStatus,
        reviewStatus: "PHYSICIAN_REVIEW_REQUIRED",
        physicianClinicalResponsibilityAccepted: false,
        clinicalResponsibilityAttestedAt: null,
        clinicalResponsibilityAttestedById: null,
        reviewedAt: null,
        reviewedById: null,
        generatedAt: new Date()
      }
    });

    await createVersion({
      structuredDataId: record.id,
      data: structuredData,
      changedById: input.session.user.id,
      changeReason: input.regenerate ? "regeneracao por IA" : "geracao por IA"
    });
  } else {
    const storagePayload = buildStructuredDataStoragePayload(structuredData);
    record = await prisma.clinicalStructuredData.create({
      data: {
        consultationId: consultation.id,
        patientId: consultation.patientId,
        doctorId: consultation.doctorId,
        organizationId: consultation.organizationId,
        schemaVersion: CLINICAL_STRUCTURED_SCHEMA_VERSION,
        sourceTranscriptId: transcriptRecord?.id ?? null,
        sourceClinicalNoteId: clinicalNote?.id ?? null,
        ...storagePayload,
        validationStatus,
        reviewStatus: "PHYSICIAN_REVIEW_REQUIRED"
      }
    });

    await createVersion({
      structuredDataId: record.id,
      data: structuredData,
      changedById: input.session.user.id,
      changeReason: "geracao inicial por IA"
    });
  }

  await writeAuditLog({
    action: input.regenerate ? "STRUCTURED_DATA_REGENERATED" : "STRUCTURED_DATA_GENERATED",
    organizationId: input.session.user.organizationId,
    doctorId: input.session.user.id,
    consultationId: consultation.id,
    entityType: "ClinicalStructuredData",
    entityId: record.id,
    request: input.request,
    metadata: auditMetadata({
      consultationId: consultation.id,
      structuredDataId: record.id,
      schemaVersion: CLINICAL_STRUCTURED_SCHEMA_VERSION,
      reviewStatus: record.reviewStatus
    })
  });

  return {
    record,
    data: structuredData
  };
}

export async function updateStructuredData(input: {
  session: DoctorSession;
  consultationId: string;
  data: ClinicalStructuredData;
  changeReason?: string | null;
  request?: Request;
}) {
  const existing = await getStructuredDataForConsultation(input.session, input.consultationId);

  if (!existing) {
    throw new Error("Dados estruturados nao encontrados.");
  }

  let data = clinicalStructuredDataSchema.parse(input.data);
  const safety = validateStructuredClinicalSafety(data, {
    reviewedByPhysician: data.review.reviewed_by_physician,
    allowedIdentifiers: {
      cpf: existing.data.patient.cpf,
      cns: existing.data.patient.cns,
      phone: existing.data.patient.phone,
      birthDate: existing.data.patient.birth_date,
      crm: existing.data.professional.council_number,
      cnes: existing.data.facility.cnes
    }
  });
  data = clinicalStructuredDataSchema.parse(safety.sanitizedData);
  await createVersion({
    structuredDataId: existing.record.id,
    data,
    changedById: input.session.user.id,
    changeReason: input.changeReason || "edicao manual pelo profissional"
  });

  const record = await prisma.clinicalStructuredData.update({
    where: { id: existing.record.id },
    data: {
      ...buildStructuredDataStoragePayload(data),
      validationStatus: safety.blocked
        ? "INVALID"
        : safety.findings.length
          ? "NEEDS_REVIEW"
          : validationStatusFor(data),
      reviewStatus: data.review.reviewed_by_physician
        ? "PHYSICIAN_REVIEWED"
        : "PHYSICIAN_REVIEW_REQUIRED",
      reviewedAt: data.review.reviewed_at ? new Date(data.review.reviewed_at) : null,
      reviewedById: data.review.reviewed_by_physician ? input.session.user.id : null
    }
  });

  await writeAuditLog({
    action: "STRUCTURED_DATA_EDITED",
    organizationId: input.session.user.organizationId,
    doctorId: input.session.user.id,
    consultationId: input.consultationId,
    entityType: "ClinicalStructuredData",
    entityId: record.id,
    request: input.request,
    metadata: auditMetadata({
      consultationId: input.consultationId,
      structuredDataId: record.id,
      schemaVersion: CLINICAL_STRUCTURED_SCHEMA_VERSION,
      reviewStatus: record.reviewStatus
    })
  });

  return {
    record,
    data
  };
}

export async function reviewStructuredData(input: {
  session: DoctorSession;
  consultationId: string;
  structuredDataId?: string | null;
  confirmed: boolean;
  physicianClinicalResponsibilityAccepted?: boolean;
  clinicalResponsibilityAttestationVersion?: string | null;
  request?: Request;
}) {
  if (!input.confirmed) {
    throw new Error("Confirmacao de revisao profissional obrigatoria.");
  }

  const existing = await getStructuredDataForConsultation(input.session, input.consultationId);

  if (!existing) {
    throw new Error("Dados estruturados nao encontrados.");
  }

  if (input.structuredDataId && input.structuredDataId !== existing.record.id) {
    throw new Error("Dados estruturados nao encontrados.");
  }

  const reviewedAt = new Date().toISOString();
  let data = clinicalStructuredDataSchema.parse({
    ...existing.data,
    review: {
      ...existing.data.review,
      reviewed_by_physician: true,
      reviewed_at: reviewedAt
    }
  });
  const safety = validateStructuredClinicalSafety(data, {
    reviewedByPhysician: true,
    physicianClinicalResponsibilityAccepted: false,
    allowedIdentifiers: {
      cpf: existing.data.patient.cpf,
      cns: existing.data.patient.cns,
      phone: existing.data.patient.phone,
      birthDate: existing.data.patient.birth_date,
      crm: existing.data.professional.council_number,
      cnes: existing.data.facility.cnes
    }
  });

  if (safety.blocked) {
    throw new Error("Conteudo clinico decisorio gerado por IA deve ser removido ou regenerado antes da revisao documental.");
  }

  data = clinicalStructuredDataSchema.parse(safety.sanitizedData);

  await createVersion({
    structuredDataId: existing.record.id,
    data,
    changedById: input.session.user.id,
    changeReason: "marcado como revisado pelo profissional"
  });

  const record = await prisma.clinicalStructuredData.update({
    where: { id: existing.record.id },
    data: {
      ...buildStructuredDataStoragePayload(data),
      validationStatus:
        safety.findings.length && ["high", "critical"].includes(safety.severity)
          ? "NEEDS_REVIEW"
          : validationStatusFor(data),
      reviewStatus: "PHYSICIAN_REVIEWED",
      physicianClinicalResponsibilityAccepted: false,
      clinicalResponsibilityAttestationVersion: null,
      clinicalResponsibilityAttestedAt: null,
      clinicalResponsibilityAttestedById: null,
      reviewedAt: new Date(reviewedAt),
      reviewedById: input.session.user.id
    }
  });

  await writeAuditLog({
    action: "STRUCTURED_DATA_REVIEWED",
    organizationId: input.session.user.organizationId,
    doctorId: input.session.user.id,
    consultationId: input.consultationId,
    entityType: "ClinicalStructuredData",
    entityId: record.id,
    request: input.request,
    metadata: auditMetadata({
      consultationId: input.consultationId,
      structuredDataId: record.id,
      schemaVersion: CLINICAL_STRUCTURED_SCHEMA_VERSION,
      reviewStatus: record.reviewStatus,
      status: record.validationStatus,
      isDraft: false,
      blockedReason: safety.findings.length ? "clinical_safety_findings_present" : null,
      errorCode: safety.blocked ? "CLINICAL_SAFETY_BLOCKED" : null,
      physicianClinicalResponsibilityAccepted: false,
      safetySeverity: safety.severity,
      safetyFindingCount: safety.findings.length,
      containsDefinitiveDiagnosis: safety.containsDefinitiveDiagnosis,
      containsAutonomousPrescription: safety.containsAutonomousPrescription,
      containsRedFlags: safety.containsRedFlags
    })
  });

  return {
    record,
    data
  };
}

export function assertStructuredPdfExportAllowed(data: ClinicalStructuredData, draft: boolean) {
  if (!data.review.reviewed_by_physician && !draft) {
    throw new Error("PDF final exige revisao profissional. Use draft=true para rascunho marcado.");
  }
}

export function prepareStructuredDataForExport(
  data: ClinicalStructuredData,
  _options: { physicianClinicalResponsibilityAccepted?: boolean } = {}
) {
  void _options;

  const safety = data.review.reviewed_by_physician
    ? assertSafeForFinalExport(
        data,
        allowedIdentifiersFromData(data),
        // Deprecated compatibility field: low-risk mode never unlocks AI clinical decisions.
        false
      )
    : assertSafeForDraftExport(data, allowedIdentifiersFromData(data));

  return clinicalStructuredDataSchema.parse(safety.sanitizedData);
}

export function buildStructuredExportFileName(
  data: ClinicalStructuredData,
  extension: "txt" | "pdf" | "json"
) {
  const rawName = data.patient.name === "não informado" ? "paciente" : data.patient.name;
  const patient = rawName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  return `anamnese-pro-${patient || "paciente"}-${data.consultation.consultation_id}.${extension}`;
}

export async function registerStructuredClinicalExport(input: {
  session: DoctorSession;
  request?: Request;
  consultationId: string;
  structuredDataId?: string | null;
  exportType: ClinicalExportType;
  status?: ClinicalExportStatus;
  isDraft?: boolean;
  reviewStatus?: string;
  schemaVersion?: string;
  blockedReason?: string | null;
  errorCode?: string | null;
  fileUrl?: string | null;
  physicianClinicalResponsibilityAccepted?: boolean | null;
}) {
  const reviewed = input.reviewStatus === "PHYSICIAN_REVIEWED";
  const isDraft = input.isDraft ?? !reviewed;
  const status = input.status ?? (isDraft ? "EXPORTED_DRAFT" : "EXPORTED_FINAL");
  const action = exportAuditAction(input.exportType, status, isDraft);
  const metadata = assertNoSensitiveClinicalDataInPersistedJson(
    auditMetadata({
      consultationId: input.consultationId,
      structuredDataId: input.structuredDataId,
      exportType: input.exportType,
      schemaVersion: input.schemaVersion,
      reviewStatus: input.reviewStatus,
      status,
      isDraft,
      blockedReason: input.blockedReason,
      errorCode: input.errorCode,
      physicianClinicalResponsibilityAccepted: input.physicianClinicalResponsibilityAccepted
    }),
    "ClinicalExport.metadata"
  );
  const safeMetadata = assertNoSensitiveClinicalDataInPersistedJson(
    sanitizeAuditMetadata(metadata),
    "AuditLog.metadata"
  ) as Prisma.InputJsonValue;

  await prisma.$transaction(async (tx) => {
    const clinicalExport = await tx.clinicalExport.create({
      data: {
        consultationId: input.consultationId,
        structuredDataId: input.structuredDataId ?? null,
        userId: input.session.user.id,
        organizationId: input.session.user.organizationId,
        exportType: input.exportType,
        status,
        isDraft,
        reviewStatusAtExport: input.reviewStatus ?? null,
        blockedReason: input.blockedReason ?? null,
        errorCode: input.errorCode ?? null,
        fileUrl: input.fileUrl ?? null,
        metadata: safeMetadata
      }
    });

    await tx.auditLog.create({
      data: {
        action,
        organizationId: input.session.user.organizationId,
        userId: input.session.user.id,
        doctorId: input.session.user.id,
        consultationId: input.consultationId,
        entityType: input.exportType.endsWith("_PREVIEW") ? "ClinicalIntegrationPreview" : "ClinicalExport",
        entityId: clinicalExport.id,
        metadata: safeMetadata,
        ipAddress: getIpAddress(input.request),
        userAgent: input.request?.headers.get("user-agent") || null
      }
    });
  });
}

function exportAuditAction(
  exportType: ClinicalExportType,
  status: ClinicalExportStatus,
  isDraft: boolean
): AuditAction {
  if (status === "FAILED" || status === "NOT_FOUND_STRUCTURED_DATA") {
    return exportType.endsWith("_PREVIEW") ? "PREVIEW_FAILED" : "EXPORT_FAILED";
  }
  if (status === "BLOCKED_REQUIRES_REVIEW" && exportType === "PDF") {
    return "EXPORT_PDF_BLOCKED_REQUIRES_REVIEW";
  }

  if (exportType === "COPY_TEXT") return isDraft ? "EXPORT_COPY_TEXT_DRAFT" : "EXPORT_COPY_TEXT_FINAL";
  if (exportType === "TXT") return isDraft ? "EXPORT_TXT_DRAFT" : "EXPORT_TXT_FINAL";
  if (exportType === "JSON") return isDraft ? "EXPORT_JSON_DRAFT" : "EXPORT_JSON_FINAL";
  if (exportType === "PDF") return isDraft ? "EXPORT_PDF_DRAFT" : "EXPORT_PDF_FINAL";
  if (exportType === "ESUS_PREVIEW") return isDraft ? "ESUS_PREVIEW_DRAFT" : "ESUS_PREVIEW_FINAL";
  return isDraft ? "FHIR_PREVIEW_DRAFT" : "FHIR_PREVIEW_FINAL";
}

export function structuredDataResponse(record: {
  id: string;
  validationStatus: string;
  reviewStatus: string;
  schemaVersion: string;
  generatedAt: Date;
  reviewedAt: Date | null;
  updatedAt: Date;
  physicianClinicalResponsibilityAccepted?: boolean | null;
  clinicalResponsibilityAttestationVersion?: string | null;
  clinicalResponsibilityAttestedAt?: Date | null;
  clinicalResponsibilityAttestedById?: string | null;
}, data: ClinicalStructuredData) {
  return {
    id: record.id,
    validationStatus: record.validationStatus,
    reviewStatus: record.reviewStatus,
    schemaVersion: record.schemaVersion,
    generatedAt: record.generatedAt.toISOString(),
    reviewedAt: record.reviewedAt?.toISOString() ?? null,
    updatedAt: record.updatedAt.toISOString(),
    physicianClinicalResponsibilityAccepted: record.physicianClinicalResponsibilityAccepted ?? false,
    clinicalResponsibilityAttestationVersion: record.clinicalResponsibilityAttestationVersion ?? null,
    clinicalResponsibilityAttestedAt: record.clinicalResponsibilityAttestedAt?.toISOString() ?? null,
    clinicalResponsibilityAttestedById: record.clinicalResponsibilityAttestedById ?? null,
    data
  };
}

export const structuredExporters = {
  copyText: buildEsusCopyTextExport,
  txt: buildStructuredTxtExport,
  json: buildStructuredJsonExport,
  pdf: buildStructuredPdfExport,
  esusPreview: mapClinicalStructuredDataToEsusPreview,
  fhirPreview: mapClinicalStructuredDataToFhirPreview
};

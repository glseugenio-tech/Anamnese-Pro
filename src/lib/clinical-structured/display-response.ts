import {
  type ClinicalSafetyResult,
  validateStructuredClinicalSafety
} from "@/lib/clinical-safety/clinical-safety.guard";
import type { ClinicalStructuredData } from "@/lib/clinical-structured/schemas/clinical-structured.schema";

type StructuredDisplayRecord = {
  id: string;
  consultationId?: string;
  validationStatus: string;
  reviewStatus: string;
  schemaVersion: string;
  generatedAt: Date | string;
  reviewedAt: Date | string | null;
  updatedAt: Date | string;
  physicianClinicalResponsibilityAccepted?: boolean | null;
  clinicalResponsibilityAttestationVersion?: string | null;
  clinicalResponsibilityAttestedAt?: Date | string | null;
  clinicalResponsibilityAttestedById?: string | null;
};

type DisplaySafetyCheck = {
  safe: boolean;
  blocked: boolean;
  severity: string;
  findings: Array<{
    type: string;
    severity: string;
    field: string;
    message: string;
  }>;
  requiredActions: string[];
  allowedForFinalExport: boolean;
};

const BLOCKING_SEVERITIES = new Set(["high", "critical"]);

const GENERIC_FINDING_MESSAGE =
  "Conteudo decisorio gerado por IA foi detectado e esta bloqueado para exibicao no modo documental seguro.";

const FIELD_BY_FINDING: Record<string, string> = {
  hallucinated_identifier: "identificacao",
  autonomous_diagnosis: "documentacao",
  autonomous_prescription: "documentacao",
  triage_or_risk_classification: "documentacao",
  exam_or_referral_recommendation: "documentacao",
  prognosis: "documentacao",
  red_flag_output: "documentacao"
};

function toIso(value: Date | string | null | undefined) {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : value;
}

function allowedIdentifiersFromStructuredData(data: ClinicalStructuredData) {
  return {
    cpf: data.patient.cpf,
    cns: data.patient.cns,
    phone: data.patient.phone,
    birthDate: data.patient.birth_date,
    crm: data.professional.council_number,
    cnes: data.facility.cnes
  };
}

export function isStructuredDisplaySafetyBlocked(safetyCheck: Pick<
  DisplaySafetyCheck,
  "blocked" | "safe" | "severity"
> | null | undefined) {
  return (
    safetyCheck?.blocked === true ||
    safetyCheck?.safe === false ||
    BLOCKING_SEVERITIES.has(safetyCheck?.severity ?? "")
  );
}

export function buildStructuredDisplaySafetyCheck(data: ClinicalStructuredData) {
  return validateStructuredClinicalSafety(data, {
    reviewedByPhysician: data.review.reviewed_by_physician,
    physicianClinicalResponsibilityAccepted: false,
    allowedIdentifiers: allowedIdentifiersFromStructuredData(data)
  });
}

export function sanitizeSafetyCheckForDisplay(
  safetyCheck: ClinicalSafetyResult
): DisplaySafetyCheck {
  const blocked = isStructuredDisplaySafetyBlocked(safetyCheck);

  return {
    safe: safetyCheck.safe && !blocked,
    blocked,
    severity: safetyCheck.severity,
    findings: safetyCheck.findings.map((finding) => ({
      type: finding.code,
      severity: finding.severity,
      field: FIELD_BY_FINDING[finding.code] ?? "documentacao",
      message: GENERIC_FINDING_MESSAGE
    })),
    requiredActions: blocked
      ? [
          "Regenerar documentacao em modo estritamente documental.",
          "Remover trechos decisorios antes de nova revisao."
        ]
      : [],
    allowedForFinalExport: !blocked
  };
}

export function toStructuredDataDisplayResponse(
  record: StructuredDisplayRecord,
  data: ClinicalStructuredData,
  safetyCheck: ClinicalSafetyResult = buildStructuredDisplaySafetyCheck(data)
) {
  const sanitizedSafetyCheck = sanitizeSafetyCheckForDisplay(safetyCheck);
  const safeToDisplay = !isStructuredDisplaySafetyBlocked(sanitizedSafetyCheck);

  return {
    id: record.id,
    consultationId: record.consultationId ?? data.consultation.consultation_id,
    safeToDisplay,
    validationStatus: record.validationStatus,
    reviewStatus: record.reviewStatus,
    schemaVersion: record.schemaVersion,
    generatedAt: toIso(record.generatedAt),
    reviewedAt: toIso(record.reviewedAt),
    updatedAt: toIso(record.updatedAt),
    physicianClinicalResponsibilityAccepted: record.physicianClinicalResponsibilityAccepted ?? false,
    clinicalResponsibilityAttestationVersion: record.clinicalResponsibilityAttestationVersion ?? null,
    clinicalResponsibilityAttestedAt: toIso(record.clinicalResponsibilityAttestedAt),
    clinicalResponsibilityAttestedById: record.clinicalResponsibilityAttestedById ?? null,
    safetyCheck: sanitizedSafetyCheck,
    data: safeToDisplay ? data : null
  };
}

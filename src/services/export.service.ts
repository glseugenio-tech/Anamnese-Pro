import {
  AI_REVIEW_NOTICE,
  CLINICAL_JUDGMENT_NOTICE,
  MEDICAL_REVIEW_NOTICE,
  PRODUCT_NAME
} from "@/lib/constants";

export type SoapNoteText = {
  subjective?: string;
  objective?: string;
  assessment?: string;
  plan?: string;
};

export type BuildClinicalExportTextInput = {
  header?: string;
  specialtyLabel: string;
  doctorName?: string;
  organizationName?: string;
  consultationDate?: string;
  exportedAt?: string;
  draft?: boolean;
  patientName?: string;
  patientAge?: string;
  patientSex?: string;
  chiefComplaint?: string;
  transcript?: string;
  subjective?: string;
  objective?: string;
  assessment?: string;
  plan?: string;
  uncertainties?: string;
  missingInformation?: string;
  suggestedQuestions?: string;
  missingDataChecklist?: string;
};

function fallback(value: string | undefined | null) {
  return value?.trim() || "nao informado";
}

export function buildSoapOnlyText(note: SoapNoteText) {
  return [
    "S - Subjetivo / HDA",
    fallback(note.subjective),
    "",
    "O - Objetivo",
    fallback(note.objective),
    "",
    "A - Avaliacao clinica provisoria",
    fallback(note.assessment),
    "",
    "P - Plano sugerido para revisao",
    fallback(note.plan)
  ].join("\n");
}

export function buildShortClinicalSummary(input: BuildClinicalExportTextInput) {
  return [
    "Resumo clinico",
    `Paciente: ${fallback(input.patientName)}`,
    `Especialidade: ${input.specialtyLabel}`,
    `Queixa principal: ${fallback(input.chiefComplaint)}`,
    "",
    "Avaliacao provisoria",
    fallback(input.assessment),
    "",
    "Plano para revisao",
    fallback(input.plan),
    "",
    AI_REVIEW_NOTICE
  ].join("\n");
}

export function buildClinicalExportText(input: BuildClinicalExportTextInput) {
  return [
    input.draft ? "Rascunho gerado por IA - revisao medica obrigatoria" : null,
    input.header ?? `${PRODUCT_NAME} - Nota clinica SOAP`,
    `Paciente: ${fallback(input.patientName)}`,
    `Idade: ${fallback(input.patientAge)}`,
    `Sexo: ${fallback(input.patientSex)}`,
    `Medico: ${fallback(input.doctorName)}`,
    `Organizacao: ${fallback(input.organizationName)}`,
    `Data da consulta: ${fallback(input.consultationDate)}`,
    `Especialidade: ${input.specialtyLabel}`,
    `Queixa principal: ${fallback(input.chiefComplaint)}`,
    `Exportada em: ${input.exportedAt ?? new Date().toLocaleString("pt-BR")}`,
    "",
    buildSoapOnlyText(input),
    "",
    "Transcricao",
    fallback(input.transcript),
    "",
    "Informacoes incertas",
    fallback(input.uncertainties),
    "",
    "Informacoes nao informadas",
    fallback(input.missingInformation),
    "",
    "Perguntas complementares sugeridas",
    fallback(input.suggestedQuestions),
    "",
    "Lacunas importantes",
    fallback(input.missingDataChecklist),
    "",
    AI_REVIEW_NOTICE,
    CLINICAL_JUDGMENT_NOTICE,
    MEDICAL_REVIEW_NOTICE
  ]
    .filter(Boolean)
    .join("\n");
}

export function buildReviewedPdfFooter() {
  return "Documento gerado com apoio de IA e revisado pelo medico responsavel.";
}

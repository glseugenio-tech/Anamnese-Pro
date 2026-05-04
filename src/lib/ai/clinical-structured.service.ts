import "server-only";

import { AI_REVIEW_NOTICE, DEFAULT_CLINICAL_MODEL } from "@/lib/constants";
import {
  CLINICAL_STRUCTURED_PROMPT_VERSION,
  CLINICAL_STRUCTURED_SYSTEM_PROMPT,
  CLINICAL_STRUCTURED_USER_PROMPT
} from "@/lib/ai/prompts/clinical-structured-v1";
import {
  CLINICAL_STRUCTURED_SCHEMA_VERSION,
  clinicalStructuredDataSchema,
  type ClinicalStructuredData
} from "@/lib/clinical-structured/schemas/clinical-structured.schema";
import { validateStructuredClinicalSafety } from "@/lib/clinical-safety/clinical-safety.guard";
import { getOpenAIClient } from "@/lib/openai";

type PatientInput = {
  name?: string | null;
  age?: string | number | null;
  birthDate?: string | null;
  sex?: string | null;
  cns?: string | null;
  cpf?: string | null;
  phone?: string | null;
};

type ProfessionalInput = {
  name?: string | null;
  council?: string | null;
  councilNumber?: string | null;
  specialty?: string | null;
};

type FacilityInput = {
  name?: string | null;
  cnes?: string | null;
  municipality?: string | null;
  state?: string | null;
};

type ClinicalNoteInput = {
  subjective?: string | null;
  objective?: string | null;
  assessment?: string | null;
  plan?: string | null;
};

export type GenerateClinicalStructuredDataInput = {
  consultationId: string;
  consultationDate?: string | Date | null;
  consultationSetting?: string | null;
  consultationType?: string | null;
  patient?: PatientInput;
  professional?: ProfessionalInput;
  facility?: FacilityInput;
  specialty?: string | null;
  chiefComplaint?: string | null;
  transcriptRaw?: string | null;
  transcriptClean?: string | null;
  clinicalNote?: ClinicalNoteInput | null;
  template?: unknown;
  promptVersion?: string;
  aiModel?: string | null;
  transcriptId?: string | null;
  clinicalNoteId?: string | null;
  sourceTranscriptId?: string | null;
  sourceClinicalNoteId?: string | null;
};

const NOT_INFORMED = "não informado";
const CLINICAL_RESPONSIBILITY_NOTICE =
  "Documento gerado com apoio de IA e sujeito à revisão obrigatória do profissional de saúde. A ferramenta não substitui julgamento clínico, diagnóstico ou conduta médica.";

const MAX_SOURCE_QUOTE_LENGTH = 500;

const SOAP_FALLBACK = {
  S: "Subjetivo: não informado na transcrição disponível.",
  O: "Objetivo: não há dados objetivos relatados na transcrição disponível.",
  A: "Avaliação: dados insuficientes para avaliação clínica provisória. Revisão profissional obrigatória.",
  P: "Plano: complementar anamnese e revisar dados clínicos antes de qualquer conduta."
};

function valueOrNotInformed(value?: string | number | null) {
  if (value === null || value === undefined) return NOT_INFORMED;
  const normalized = String(value).trim();
  return normalized || NOT_INFORMED;
}

function parseAge(age?: string | number | null) {
  if (typeof age === "number" && Number.isFinite(age) && age >= 0) {
    return Math.floor(age);
  }

  const digits = String(age ?? "").match(/\d+/)?.[0];
  if (!digits) return null;

  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function mapSex(sex?: string | null): ClinicalStructuredData["patient"]["sex"] {
  const normalized = valueOrNotInformed(sex).toLowerCase();
  if (["male", "masculino", "m"].includes(normalized)) return "masculino";
  if (["female", "feminino", "f"].includes(normalized)) return "feminino";
  if (["other", "outro"].includes(normalized)) return "outro";
  return "não informado";
}

function mapSetting(setting?: string | null): ClinicalStructuredData["consultation"]["setting"] {
  const normalized = valueOrNotInformed(setting).toLowerCase();
  if (normalized.includes("ubs")) return "ubs";
  if (normalized.includes("tele")) return "telemedicina";
  if (normalized.includes("hospital")) return "hospital";
  if (normalized.includes("clínica") || normalized.includes("clinica")) return "clínica";
  if (normalized !== NOT_INFORMED) return "outro";
  return "não informado";
}

function mapConsultationType(
  type?: string | null
): ClinicalStructuredData["consultation"]["type"] {
  const normalized = valueOrNotInformed(type).toLowerCase();
  if (normalized.includes("primeira")) return "primeira_consulta";
  if (normalized.includes("retorno")) return "retorno";
  if (normalized.includes("espont")) return "demanda_espontanea";
  if (normalized.includes("urg")) return "urgencia";
  if (normalized.includes("acompan")) return "acompanhamento";
  return "não informado";
}

function isoDate(value?: string | Date | null) {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && value.trim()) {
    const date = new Date(value);
    if (!Number.isNaN(date.valueOf())) return date.toISOString();
  }
  return new Date().toISOString();
}

function maybeQuote(...values: Array<string | null | undefined>) {
  const first = values.find((value) => value?.trim());
  return first?.trim().slice(0, MAX_SOURCE_QUOTE_LENGTH) || NOT_INFORMED;
}

function buildCopyText(input: GenerateClinicalStructuredDataInput, note: ClinicalNoteInput) {
  const chiefComplaint = valueOrNotInformed(input.chiefComplaint);
  const transcript = valueOrNotInformed(input.transcriptClean || input.transcriptRaw);

  return [
    "QUEIXA PRINCIPAL:",
    chiefComplaint,
    "",
    "HISTÓRIA DA DOENÇA ATUAL:",
    note.subjective || transcript,
    "",
    "SINTOMAS ASSOCIADOS:",
    "não informado",
    "",
    "SINTOMAS NEGADOS RELEVANTES:",
    "não informado",
    "",
    "ANTECEDENTES:",
    "não informado",
    "",
    "MEDICAMENTOS EM USO:",
    "não informado",
    "",
    "ALERGIAS:",
    "não informado",
    "",
    "HÁBITOS / CONTEXTO:",
    "não informado",
    "",
    "DADOS OBJETIVOS RELATADOS:",
    note.objective || "não informado",
    "",
    "AVALIAÇÃO / HIPÓTESES A CONSIDERAR:",
    note.assessment || "não informado",
    "",
    "PLANO / CONDUTA — RASCUNHO PARA REVISÃO:",
    note.plan || "não informado",
    "",
    "LACUNAS IMPORTANTES:",
    "Revisar campos não informados e confirmar baixa confiança com paciente/profissional.",
    "",
    "AVISO:",
    CLINICAL_RESPONSIBILITY_NOTICE
  ].join("\n");
}

export function buildFallbackClinicalStructuredData(
  input: GenerateClinicalStructuredDataInput,
  reason = "gerado por fallback controlado"
): ClinicalStructuredData {
  const note: ClinicalNoteInput = input.clinicalNote ?? {};
  const generatedAt = new Date().toISOString();
  const chiefComplaint = valueOrNotInformed(input.chiefComplaint);
  const transcript = valueOrNotInformed(input.transcriptClean || input.transcriptRaw);
  const hda = valueOrNotInformed(note.subjective || transcript);
  const copyText = buildCopyText(input, note);
  const sourceTranscriptId = valueOrNotInformed(input.sourceTranscriptId);
  const sourceClinicalNoteId = valueOrNotInformed(input.sourceClinicalNoteId);

  return clinicalStructuredDataSchema.parse({
    schema_version: CLINICAL_STRUCTURED_SCHEMA_VERSION,
    document_type: "anamnese_ai_assisted",
    review: {
      ai_generated: true,
      requires_physician_review: true,
      reviewed_by_physician: false,
      reviewed_at: null,
      clinical_responsibility_notice: CLINICAL_RESPONSIBILITY_NOTICE
    },
    patient: {
      name: valueOrNotInformed(input.patient?.name),
      age: parseAge(input.patient?.age),
      birth_date: input.patient?.birthDate?.trim() || null,
      sex: mapSex(input.patient?.sex),
      cns: valueOrNotInformed(input.patient?.cns),
      cpf: valueOrNotInformed(input.patient?.cpf),
      phone: valueOrNotInformed(input.patient?.phone)
    },
    professional: {
      name: valueOrNotInformed(input.professional?.name),
      council: input.professional?.council === "CRM" || input.professional?.council === "COREN"
        ? input.professional.council
        : input.professional?.council
          ? "outro"
          : "não informado",
      council_number: valueOrNotInformed(input.professional?.councilNumber),
      specialty: valueOrNotInformed(input.professional?.specialty || input.specialty)
    },
    facility: {
      name: valueOrNotInformed(input.facility?.name),
      cnes: valueOrNotInformed(input.facility?.cnes),
      municipality: valueOrNotInformed(input.facility?.municipality),
      state: valueOrNotInformed(input.facility?.state)
    },
    consultation: {
      consultation_id: input.consultationId,
      date: isoDate(input.consultationDate),
      setting: mapSetting(input.consultationSetting),
      type: mapConsultationType(input.consultationType),
      specialty: valueOrNotInformed(input.specialty || input.professional?.specialty),
      chief_complaint: {
        value: chiefComplaint,
        source_quote: maybeQuote(input.chiefComplaint, input.transcriptClean, input.transcriptRaw),
        confidence: chiefComplaint === NOT_INFORMED ? "baixa" : "média",
        needs_review: true
      }
    },
    clinical_data: {
      history_present_illness: {
        summary: hda,
        timeline: []
      },
      symptoms: {
        positive: [],
        negative: []
      },
      pain_or_main_symptom_characterization: {
        location: NOT_INFORMED,
        onset: NOT_INFORMED,
        duration: NOT_INFORMED,
        intensity: NOT_INFORMED,
        quality: NOT_INFORMED,
        radiation: NOT_INFORMED,
        aggravating_factors: [],
        relieving_factors: [],
        associated_symptoms: []
      },
      medications: [],
      allergies: [],
      past_medical_history: [],
      family_history: [],
      lifestyle: {
        smoking: NOT_INFORMED,
        alcohol: NOT_INFORMED,
        substance_use: NOT_INFORMED,
        physical_activity: NOT_INFORMED,
        occupation: NOT_INFORMED
      },
      vital_signs: [],
      previous_exams: [],
      previous_conducts: []
    },
    risk_and_safety: {
      red_flags: [],
      missing_data: [
        {
          field: "dados clínicos estruturados",
          why_it_matters: "Campos não informados podem afetar a qualidade da documentação clínica.",
          suggested_question: "Confirmar sintomas, antecedentes, medicamentos, alergias e sinais de alerta.",
          priority: "média"
        }
      ],
      low_confidence_items: [
        {
          field: "estruturação clínica",
          value: reason,
          reason: "A saída estruturada precisa de revisão profissional antes de uso no prontuário oficial.",
          suggested_action: "revisar com paciente/profissional"
        }
      ]
    },
    soap: {
      S: valueOrNotInformed(note.subjective || hda),
      O: valueOrNotInformed(note.objective),
      A: valueOrNotInformed(note.assessment),
      P: valueOrNotInformed(note.plan),
      limitations: [
        "Não contém diagnóstico definitivo.",
        "Não contém prescrição autônoma.",
        "Documento sujeito à revisão profissional."
      ]
    },
    export_texts: {
      copy_to_esus_text: copyText,
      txt_text: copyText,
      short_summary: chiefComplaint === NOT_INFORMED ? "Resumo não informado." : chiefComplaint
    },
    metadata: {
      language: "pt-BR",
      ai_model: DEFAULT_CLINICAL_MODEL,
      prompt_version: input.promptVersion || CLINICAL_STRUCTURED_PROMPT_VERSION,
      generated_at: generatedAt,
      source: {
        transcript_id: sourceTranscriptId,
        clinical_note_id: sourceClinicalNoteId
      }
    }
  });
}

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function recordValue(record: UnknownRecord | undefined, key: string): UnknownRecord | undefined {
  const value = record?.[key];
  return isRecord(value) ? value : undefined;
}

function arrayValue(record: UnknownRecord | undefined, key: string): unknown[] | undefined {
  const value = record?.[key];
  return Array.isArray(value) ? value : undefined;
}

function stringValue(record: UnknownRecord | undefined, key: string, fallback = NOT_INFORMED) {
  const value = record?.[key];
  if (typeof value === "string" || typeof value === "number") {
    const normalized = valueOrNotInformed(value);
    return key === "source_quote" && normalized.length > MAX_SOURCE_QUOTE_LENGTH
      ? normalized.slice(0, MAX_SOURCE_QUOTE_LENGTH)
      : normalized;
  }
  return fallback;
}

function isBlankOrNotInformed(value: unknown) {
  return valueOrNotInformed(typeof value === "string" || typeof value === "number" ? value : "").toLowerCase() ===
    NOT_INFORMED;
}

function safeSoapField(value: unknown, fallback: string) {
  if (isBlankOrNotInformed(value)) return fallback;
  return valueOrNotInformed(value as string | number);
}

function normalizeConfidence(value: unknown): ClinicalStructuredData["consultation"]["chief_complaint"]["confidence"] {
  return value === "alta" || value === "média" || value === "baixa" ? value : "baixa";
}

function normalizePriority(value: unknown): ClinicalStructuredData["risk_and_safety"]["missing_data"][number]["priority"] {
  return value === "baixa" || value === "média" || value === "alta" ? value : "média";
}

function normalizeBoolean(value: unknown, fallback = false) {
  return typeof value === "boolean" ? value : fallback;
}

function normalizeStringArray(value: unknown[] | undefined) {
  return (value ?? [])
    .filter((item): item is string | number => typeof item === "string" || typeof item === "number")
    .map((item) => valueOrNotInformed(item))
    .filter((item) => item !== NOT_INFORMED);
}

function normalizeTimeline(
  value: unknown[] | undefined
): ClinicalStructuredData["clinical_data"]["history_present_illness"]["timeline"] {
  return (value ?? []).filter(isRecord).map((item) => ({
    event: stringValue(item, "event"),
    time_reference: stringValue(item, "time_reference"),
    source_quote: stringValue(item, "source_quote"),
    confidence: normalizeConfidence(item.confidence)
  }));
}

function normalizePositiveSymptoms(
  value: unknown[] | undefined
): ClinicalStructuredData["clinical_data"]["symptoms"]["positive"] {
  return (value ?? []).filter(isRecord).map((item) => {
    const confidence = normalizeConfidence(item.confidence);
    return {
      name: stringValue(item, "name"),
      details: stringValue(item, "details"),
      source_quote: stringValue(item, "source_quote"),
      confidence,
      needs_review: confidence === "baixa" ? true : normalizeBoolean(item.needs_review)
    };
  });
}

function normalizeNegativeSymptoms(
  value: unknown[] | undefined
): ClinicalStructuredData["clinical_data"]["symptoms"]["negative"] {
  return (value ?? []).filter(isRecord).map((item) => ({
    name: stringValue(item, "name"),
    source_quote: stringValue(item, "source_quote"),
    confidence: normalizeConfidence(item.confidence)
  }));
}

function normalizeMedications(
  value: unknown[] | undefined
): ClinicalStructuredData["clinical_data"]["medications"] {
  return (value ?? []).filter(isRecord).map((item) => {
    const confidence = normalizeConfidence(item.confidence);
    return {
      name: stringValue(item, "name"),
      dose: stringValue(item, "dose"),
      frequency: stringValue(item, "frequency"),
      source_quote: stringValue(item, "source_quote"),
      confidence,
      needs_review: confidence === "baixa" ? true : normalizeBoolean(item.needs_review, true)
    };
  });
}

function normalizeAllergies(
  value: unknown[] | undefined
): ClinicalStructuredData["clinical_data"]["allergies"] {
  return (value ?? []).filter(isRecord).map((item) => ({
    substance: stringValue(item, "substance"),
    reaction: stringValue(item, "reaction"),
    source_quote: stringValue(item, "source_quote"),
    confidence: normalizeConfidence(item.confidence)
  }));
}

function normalizeGenericClinicalItems(
  value: unknown[] | undefined
): ClinicalStructuredData["clinical_data"]["past_medical_history"] {
  return (value ?? []).filter(isRecord).map((item) => {
    const confidence = normalizeConfidence(item.confidence);
    return {
      value: stringValue(item, "value"),
      details: typeof item.details === "string" ? valueOrNotInformed(item.details) : undefined,
      source_quote: stringValue(item, "source_quote"),
      confidence,
      needs_review: confidence === "baixa" ? true : normalizeBoolean(item.needs_review)
    };
  });
}

function normalizeVitalSigns(
  value: unknown[] | undefined
): ClinicalStructuredData["clinical_data"]["vital_signs"] {
  const allowed = new Set(["PA", "FC", "FR", "temperatura", "SpO2", "glicemia", "peso", "altura", "outro"]);
  return (value ?? []).filter(isRecord).map((item) => ({
    type: allowed.has(String(item.type)) ? String(item.type) as ClinicalStructuredData["clinical_data"]["vital_signs"][number]["type"] : "outro",
    value: stringValue(item, "value"),
    source_quote: stringValue(item, "source_quote"),
    confidence: normalizeConfidence(item.confidence)
  }));
}

function normalizeRedFlags(
  value: unknown[] | undefined
): ClinicalStructuredData["risk_and_safety"]["red_flags"] {
  return (value ?? []).filter(isRecord).map((item) => ({
    description: stringValue(item, "description"),
    reason: stringValue(item, "reason"),
    source_quote: stringValue(item, "source_quote"),
    priority: normalizePriority(item.priority),
    recommendation: "avaliar urgência pelo profissional responsável"
  }));
}

function normalizeMissingData(
  value: unknown[] | undefined
): ClinicalStructuredData["risk_and_safety"]["missing_data"] {
  return (value ?? []).filter(isRecord).map((item) => ({
    field: stringValue(item, "field"),
    why_it_matters: stringValue(item, "why_it_matters"),
    suggested_question: stringValue(item, "suggested_question"),
    priority: normalizePriority(item.priority)
  }));
}

function normalizeLowConfidenceItems(
  value: unknown[] | undefined
): ClinicalStructuredData["risk_and_safety"]["low_confidence_items"] {
  return (value ?? []).filter(isRecord).map((item) => ({
    field: stringValue(item, "field"),
    value: stringValue(item, "value"),
    reason: stringValue(item, "reason"),
    suggested_action: "revisar com paciente/profissional"
  }));
}

function formatGenericItems(items: ClinicalStructuredData["clinical_data"]["past_medical_history"]) {
  return items.length ? items.map((item) => item.details ? `${item.value} (${item.details})` : item.value).join("; ") : NOT_INFORMED;
}

function formatMedications(items: ClinicalStructuredData["clinical_data"]["medications"]) {
  return items.length
    ? items.map((item) => `${item.name}; dose: ${item.dose}; frequência: ${item.frequency}`).join("; ")
    : NOT_INFORMED;
}

function formatAllergies(items: ClinicalStructuredData["clinical_data"]["allergies"]) {
  return items.length
    ? items.map((item) => `${item.substance}; reação: ${item.reaction}`).join("; ")
    : NOT_INFORMED;
}

function buildSafeExportTexts(data: ClinicalStructuredData): ClinicalStructuredData["export_texts"] {
  const copyText = [
    "QUEIXA PRINCIPAL:",
    valueOrNotInformed(data.consultation.chief_complaint.value),
    "",
    "HISTÓRIA DA DOENÇA ATUAL:",
    valueOrNotInformed(data.clinical_data.history_present_illness.summary),
    "",
    "ANTECEDENTES:",
    formatGenericItems([
      ...data.clinical_data.past_medical_history,
      ...data.clinical_data.family_history
    ]),
    "",
    "MEDICAMENTOS:",
    formatMedications(data.clinical_data.medications),
    "",
    "ALERGIAS:",
    formatAllergies(data.clinical_data.allergies),
    "",
    "AVALIAÇÃO:",
    valueOrNotInformed(data.soap.A),
    "",
    "PLANO:",
    valueOrNotInformed(data.soap.P),
    "",
    "AVISO:",
    data.review.clinical_responsibility_notice
  ].join("\n");

  return {
    copy_to_esus_text: copyText,
    txt_text: copyText,
    short_summary:
      data.consultation.chief_complaint.value === NOT_INFORMED
        ? "Resumo clínico não informado; revisar transcrição e nota SOAP."
        : data.consultation.chief_complaint.value
  };
}

function mergeSoap(
  defaultSoap: ClinicalStructuredData["soap"],
  aiSoap: UnknownRecord | undefined
): ClinicalStructuredData["soap"] {
  return {
    S: safeSoapField(aiSoap?.S ?? defaultSoap.S, SOAP_FALLBACK.S),
    O: safeSoapField(aiSoap?.O ?? defaultSoap.O, SOAP_FALLBACK.O),
    A: safeSoapField(aiSoap?.A ?? defaultSoap.A, SOAP_FALLBACK.A),
    P: safeSoapField(aiSoap?.P ?? defaultSoap.P, SOAP_FALLBACK.P),
    limitations: [
      "Não contém diagnóstico definitivo.",
      "Não contém prescrição autônoma.",
      "Documento sujeito à revisão profissional."
    ]
  };
}

function collectLowConfidenceItems(data: ClinicalStructuredData) {
  const items: ClinicalStructuredData["risk_and_safety"]["low_confidence_items"] = [];

  if (data.consultation.chief_complaint.confidence === "baixa") {
    items.push({
      field: "queixa principal",
      value: data.consultation.chief_complaint.value,
      reason: "Confiança baixa na extração da queixa principal.",
      suggested_action: "revisar com paciente/profissional"
    });
  }

  for (const symptom of data.clinical_data.symptoms.positive) {
    if (symptom.confidence === "baixa") {
      symptom.needs_review = true;
      items.push({
        field: `sintoma positivo: ${symptom.name}`,
        value: symptom.details,
        reason: "Confiança baixa na extração do sintoma.",
        suggested_action: "revisar com paciente/profissional"
      });
    }
  }

  for (const medication of data.clinical_data.medications) {
    if (medication.confidence === "baixa") {
      medication.needs_review = true;
      items.push({
        field: `medicamento: ${medication.name}`,
        value: `${medication.dose}; ${medication.frequency}`,
        reason: "Confiança baixa na extração do medicamento.",
        suggested_action: "revisar com paciente/profissional"
      });
    }
  }

  return items;
}

function dedupeLowConfidenceItems(
  items: ClinicalStructuredData["risk_and_safety"]["low_confidence_items"]
) {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = `${item.field}:${item.value}:${item.reason}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function buildDefaultClinicalStructuredData(
  context: GenerateClinicalStructuredDataInput
): ClinicalStructuredData {
  const base = buildFallbackClinicalStructuredData(context, "default estrutural");
  const sourceTranscriptId = valueOrNotInformed(context.transcriptId ?? context.sourceTranscriptId);
  const sourceClinicalNoteId = valueOrNotInformed(context.clinicalNoteId ?? context.sourceClinicalNoteId);
  const soap = mergeSoap({
    S: SOAP_FALLBACK.S,
    O: SOAP_FALLBACK.O,
    A: SOAP_FALLBACK.A,
    P: SOAP_FALLBACK.P,
    limitations: base.soap.limitations
  }, {
    S: context.clinicalNote?.subjective,
    O: context.clinicalNote?.objective,
    A: context.clinicalNote?.assessment,
    P: context.clinicalNote?.plan
  });
  const data: ClinicalStructuredData = {
    ...base,
    risk_and_safety: {
      red_flags: [],
      missing_data: [],
      low_confidence_items: []
    },
    soap,
    metadata: {
      ...base.metadata,
      ai_model: valueOrNotInformed(context.aiModel || DEFAULT_CLINICAL_MODEL),
      prompt_version: valueOrNotInformed(context.promptVersion || CLINICAL_STRUCTURED_PROMPT_VERSION),
      generated_at: isoDate(null),
      source: {
        transcript_id: sourceTranscriptId,
        clinical_note_id: sourceClinicalNoteId
      }
    }
  };

  data.export_texts = buildSafeExportTexts(data);
  return validateClinicalStructuredDataOrThrow(data);
}

export function mergeAiClinicalExtractionWithDefaults(
  defaultData: ClinicalStructuredData,
  aiExtraction: unknown
): ClinicalStructuredData {
  const extraction = isRecord(aiExtraction) ? aiExtraction : {};
  const clinicalData = recordValue(extraction, "clinical_data") ?? {};
  const hpi = recordValue(clinicalData, "history_present_illness");
  const symptoms = recordValue(clinicalData, "symptoms");
  const pain = recordValue(clinicalData, "pain_or_main_symptom_characterization");
  const lifestyle = recordValue(clinicalData, "lifestyle");
  const risk = recordValue(extraction, "risk_and_safety");
  const data: ClinicalStructuredData = JSON.parse(JSON.stringify(defaultData)) as ClinicalStructuredData;

  data.clinical_data = {
    history_present_illness: {
      summary: stringValue(hpi, "summary", defaultData.clinical_data.history_present_illness.summary),
      timeline: normalizeTimeline(arrayValue(hpi, "timeline"))
    },
    symptoms: {
      positive: normalizePositiveSymptoms(arrayValue(symptoms, "positive")),
      negative: normalizeNegativeSymptoms(arrayValue(symptoms, "negative"))
    },
    pain_or_main_symptom_characterization: {
      location: stringValue(pain, "location"),
      onset: stringValue(pain, "onset"),
      duration: stringValue(pain, "duration"),
      intensity: stringValue(pain, "intensity"),
      quality: stringValue(pain, "quality"),
      radiation: stringValue(pain, "radiation"),
      aggravating_factors: normalizeStringArray(arrayValue(pain, "aggravating_factors")),
      relieving_factors: normalizeStringArray(arrayValue(pain, "relieving_factors")),
      associated_symptoms: normalizeStringArray(arrayValue(pain, "associated_symptoms"))
    },
    medications: normalizeMedications(arrayValue(clinicalData, "medications")),
    allergies: normalizeAllergies(arrayValue(clinicalData, "allergies")),
    past_medical_history: normalizeGenericClinicalItems(arrayValue(clinicalData, "past_medical_history")),
    family_history: normalizeGenericClinicalItems(arrayValue(clinicalData, "family_history")),
    lifestyle: {
      smoking: stringValue(lifestyle, "smoking"),
      alcohol: stringValue(lifestyle, "alcohol"),
      substance_use: stringValue(lifestyle, "substance_use"),
      physical_activity: stringValue(lifestyle, "physical_activity"),
      occupation: stringValue(lifestyle, "occupation")
    },
    vital_signs: normalizeVitalSigns(arrayValue(clinicalData, "vital_signs")),
    previous_exams: normalizeGenericClinicalItems(arrayValue(clinicalData, "previous_exams")),
    previous_conducts: normalizeGenericClinicalItems(arrayValue(clinicalData, "previous_conducts"))
  };
  data.risk_and_safety = {
    red_flags: normalizeRedFlags(arrayValue(risk, "red_flags")),
    missing_data: normalizeMissingData(arrayValue(risk, "missing_data")),
    low_confidence_items: normalizeLowConfidenceItems(arrayValue(risk, "low_confidence_items"))
  };
  data.soap = mergeSoap(defaultData.soap, recordValue(extraction, "soap"));
  data.risk_and_safety.low_confidence_items = dedupeLowConfidenceItems([
    ...data.risk_and_safety.low_confidence_items,
    ...collectLowConfidenceItems(data)
  ]);
  data.export_texts = buildSafeExportTexts(data);

  const safety = validateStructuredClinicalSafety(data, {
    reviewedByPhysician: data.review.reviewed_by_physician,
    allowedIdentifiers: {
      cpf: defaultData.patient.cpf,
      cns: defaultData.patient.cns,
      phone: defaultData.patient.phone,
      birthDate: defaultData.patient.birth_date,
      crm: defaultData.professional.council_number,
      cnes: defaultData.facility.cnes
    }
  });

  return validateClinicalStructuredDataOrThrow(safety.sanitizedData);
}

export function validateClinicalStructuredDataOrThrow(data: unknown): ClinicalStructuredData {
  const result = clinicalStructuredDataSchema.safeParse(data);

  if (!result.success) {
    throw new Error("Dados clínicos estruturados inválidos após normalização. Nenhum dado foi salvo.");
  }

  return result.data;
}

function extractJsonFromText(text: string) {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("Resposta vazia da IA.");

  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start < 0 || end <= start) throw new Error("Resposta da IA nao contem JSON valido.");
    return JSON.parse(trimmed.slice(start, end + 1));
  }
}

export async function generateClinicalStructuredData(
  input: GenerateClinicalStructuredDataInput
): Promise<ClinicalStructuredData> {
  const defaultData = buildDefaultClinicalStructuredData({
    ...input,
    aiModel: input.aiModel || DEFAULT_CLINICAL_MODEL,
    promptVersion: input.promptVersion || CLINICAL_STRUCTURED_PROMPT_VERSION
  });
  const payload = {
    specialty: input.specialty,
    chiefComplaint: input.chiefComplaint,
    transcriptRaw: input.transcriptRaw,
    transcriptClean: input.transcriptClean,
    clinicalNote: input.clinicalNote,
    template: input.template,
    instructions: {
      review_notice: AI_REVIEW_NOTICE,
      integration_level: "level_2_structured_export_only",
      official_submission: false,
      backend_fills_administrative_fields: true
    }
  };
  let aiExtraction: unknown = {};

  try {
    const openai = getOpenAIClient();
    const response = await openai.responses.create({
      model: DEFAULT_CLINICAL_MODEL,
      input: [
        {
          role: "system",
          content: CLINICAL_STRUCTURED_SYSTEM_PROMPT
        },
        {
          role: "user",
          content: [
            CLINICAL_STRUCTURED_USER_PROMPT,
            "",
            "Entrada JSON:",
            JSON.stringify(payload, null, 2)
          ].join("\n")
        }
      ]
    });

    if (response.output_text?.trim()) {
      aiExtraction = extractJsonFromText(response.output_text);
    }
  } catch {
    aiExtraction = {
      risk_and_safety: {
        low_confidence_items: [
          {
            field: "extração clínica por IA",
            value: NOT_INFORMED,
            reason: "Falha controlada na geração por IA; dados padrão seguros foram mantidos.",
            suggested_action: "revisar com paciente/profissional"
          }
        ]
      }
    };
  }

  return mergeAiClinicalExtractionWithDefaults(defaultData, aiExtraction);
}

const FORBIDDEN_PERSISTED_JSON_KEYS = [
  "copy_to_esus_text",
  "source_quote",
  "export_texts",
  "transcript",
  "transcription",
  "transcricao",
  "transcrição",
  "soap",
  "S",
  "O",
  "A",
  "P",
  "subjective",
  "objective",
  "assessment",
  "plan",
  "subjetivo",
  "objetivo",
  "avaliacao",
  "avaliação",
  "plano",
  "history_present_illness",
  "hpi",
  "hda",
  "historia_doenca_atual",
  "história_doença_atual",
  "historia_da_doenca_atual",
  "história_da_doença_atual",
  "sintomas",
  "symptoms",
  "medications",
  "medicamentos",
  "allergies",
  "alergias",
  "past_medical_history",
  "antecedentes",
  "antecedente",
  "family_history",
  "historia_familiar",
  "história_familiar",
  "exames",
  "exams",
  "condutas",
  "previous_conducts",
  "queixa_principal",
  "chief_complaint"
] as const;

const FORBIDDEN_PERSISTED_JSON_STRING_TERMS = [
  "QUEIXA PRINCIPAL",
  "HISTÓRIA DA DOENÇA ATUAL",
  "HISTORIA DA DOENCA ATUAL",
  "HDA",
  "SINTOMAS",
  "MEDICAMENTOS",
  "ALERGIAS",
  "ANTECEDENTES",
  "SUBJETIVO",
  "OBJETIVO",
  "AVALIAÇÃO",
  "AVALIACAO",
  "PLANO",
  "CONDUTA",
  "PRESCRIÇÃO",
  "PRESCRICAO",
  "DIAGNÓSTICO",
  "DIAGNOSTICO",
  "SOAP",
  "copy_to_esus_text",
  "source_quote",
  "history_present_illness",
  "export_texts",
  "transcricao",
  "transcriÃ§Ã£o"
] as const;

const SOAP_KEYS = new Set(["s", "o", "a", "p"]);
const CLINICAL_CONTEXT_KEYS = new Set([
  "soap",
  "note",
  "nota",
  "clinical",
  "clinico",
  "clinica",
  "structured",
  "estruturado",
  "export_texts",
  "export",
  "exportacao",
  "public_summary",
  "data_json",
  "metadata"
]);

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function normalizeKey(value: string) {
  return normalizeText(value)
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function unique(values: string[]) {
  return Array.from(new Set(values));
}

function looksLikeClinicalSoapValue(value: unknown) {
  if (typeof value !== "string") return false;
  const normalized = normalizeText(value);
  return (
    normalized.length >= 20 ||
    FORBIDDEN_PERSISTED_JSON_STRING_TERMS.some((term) =>
      normalized.includes(normalizeText(term))
    ) ||
    /\b(dor|febre|tosse|dispneia|paciente|relata|nega|uso|medicamento|alergia)\b/.test(normalized)
  );
}

function soapKeyIsSensitive(input: {
  value: unknown;
  siblingKeys: string[];
  ancestors: string[];
}) {
  const soapSiblingCount = input.siblingKeys.filter((key) => SOAP_KEYS.has(key)).length;
  const hasClinicalContext = input.ancestors.some((key) => CLINICAL_CONTEXT_KEYS.has(key));

  return (
    soapSiblingCount >= 2 ||
    hasClinicalContext ||
    looksLikeClinicalSoapValue(input.value)
  );
}

const FORBIDDEN_KEY_SET = new Set(
  FORBIDDEN_PERSISTED_JSON_KEYS.map((key) => normalizeKey(key))
);

const NORMALIZED_FORBIDDEN_STRING_TERMS = FORBIDDEN_PERSISTED_JSON_STRING_TERMS.map((term) => ({
  label: term,
  normalized: normalizeText(term)
}));

function findStringMatches(value: string) {
  const normalized = normalizeText(value);
  return NORMALIZED_FORBIDDEN_STRING_TERMS
    .filter((term) => (
      ["hda", "soap"].includes(term.normalized)
        ? new RegExp(`\\b${term.normalized}\\b`).test(normalized)
        : normalized.includes(term.normalized)
    ))
    .map((term) => `term:${term.label}`);
}

function findRecursiveMatches(
  value: unknown,
  matches: string[],
  ancestors: string[] = []
) {
  if (typeof value === "string") {
    matches.push(...findStringMatches(value));
    return;
  }

  if (!value || typeof value !== "object") return;

  if (Array.isArray(value)) {
    value.forEach((item) => findRecursiveMatches(item, matches, ancestors));
    return;
  }

  const entries = Object.entries(value as Record<string, unknown>);
  const siblingKeys = entries.map(([key]) => normalizeKey(key));

  for (const [rawKey, child] of entries) {
    const key = normalizeKey(rawKey);

    if (FORBIDDEN_KEY_SET.has(key)) {
      if (!SOAP_KEYS.has(key) || soapKeyIsSensitive({ value: child, siblingKeys, ancestors })) {
        matches.push(`key:${rawKey}`);
      }
    }

    findRecursiveMatches(child, matches, [...ancestors, key]);
  }
}

export class SensitivePersistedJsonError extends Error {
  constructor(readonly matches: string[], label: string) {
    super(
      `${label} contem dados clinicos sensiveis em claro: ${matches.join(", ")}.`
    );
    this.name = "SensitivePersistedJsonError";
  }
}

export function findSensitiveClinicalDataInPersistedJson(value: unknown) {
  const matches: string[] = [];
  findRecursiveMatches(value, matches);
  return unique(matches);
}

export function containsSensitiveClinicalDataInPersistedJson(value: unknown) {
  return findSensitiveClinicalDataInPersistedJson(value).length > 0;
}

export function hasSensitiveClinicalDataInPersistedJson(value: unknown) {
  return containsSensitiveClinicalDataInPersistedJson(value);
}

export function assertNoSensitiveClinicalDataInPersistedJson<T>(
  value: T,
  label = "JSON persistido"
) {
  const matches = findSensitiveClinicalDataInPersistedJson(value);

  if (matches.length) {
    throw new SensitivePersistedJsonError(matches, label);
  }

  return value;
}

export function buildRequiresRegenerationSummary(reason: string) {
  return assertNoSensitiveClinicalDataInPersistedJson({
    clinical_payload_status: "requires_regeneration",
    requires_regeneration: true,
    reason,
    migrated_at: new Date().toISOString()
  });
}

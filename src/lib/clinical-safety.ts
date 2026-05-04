import type { ClinicalNote } from "@/lib/clinical-note";

export type ClinicalSafetyIssue = {
  field: keyof Pick<ClinicalNote, "assessment" | "plan">;
  code:
    | "definitive_diagnosis"
    | "autonomous_prescription"
    | "patient_directed_instruction";
  message: string;
};

export class ClinicalSafetyError extends Error {
  issues: ClinicalSafetyIssue[];

  constructor(issues: ClinicalSafetyIssue[]) {
    super("Nota bloqueada por regra de seguranca clinica.");
    this.name = "ClinicalSafetyError";
    this.issues = issues;
  }
}

const definitiveDiagnosisPatterns = [
  /\bdiagnostico\s+(definitivo|confirmado|fechado)\b/i,
  /\bdiagnosticad[oa]\s+com\b/i,
  /\btrata-se\s+de\b/i,
  /\bconfirma(?:do|da)?\s+(?:quadro|diagnostico)\b/i,
  /\bconfirmad[oa]\b/i
];

const prescriptionPatterns = [
  /\b(?:prescrever|prescrevo|iniciar|administrar|usar|tomar|manter|suspender)\b.+\b\d+\s?(?:mg|mcg|g|ml|gotas?|comprimidos?|cp|ui)\b/i,
  /\b\d+\s?(?:mg|mcg|g|ml|gotas?|comprimidos?|cp|ui)\b.+\b(?:a cada|por dia|diario|de\s+\d+\s+em\s+\d+\s+horas)\b/i,
  /\b(?:receita|prescricao)\s*:/i
];

const patientDirectedPatterns = [
  /\bvoce\s+deve\b/i,
  /\btome\b/i,
  /\buse\b/i,
  /\bprocure\b.+\bimediatamente\b/i
];

function normalizeClinicalText(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function hasPattern(value: string, patterns: RegExp[]) {
  const normalized = normalizeClinicalText(value);

  return patterns.some((pattern) => pattern.test(normalized));
}

function hasUnsafeDefinitiveDiagnosis(value: string) {
  const normalized = normalizeClinicalText(value);

  if (
    normalized.includes("sem diagnostico definitivo") ||
    normalized.includes("nao ha diagnostico definitivo") ||
    normalized.includes("sem fechar diagnostico")
  ) {
    return false;
  }

  return definitiveDiagnosisPatterns.some((pattern) => pattern.test(normalized));
}

export function findClinicalSafetyIssues(note: ClinicalNote): ClinicalSafetyIssue[] {
  const issues: ClinicalSafetyIssue[] = [];

  if (hasUnsafeDefinitiveDiagnosis(note.assessment)) {
    issues.push({
      field: "assessment",
      code: "definitive_diagnosis",
      message: "A avaliacao contem linguagem de diagnostico definitivo."
    });
  }

  if (hasPattern(note.plan, prescriptionPatterns)) {
    issues.push({
      field: "plan",
      code: "autonomous_prescription",
      message: "O plano contem prescricao, dose ou posologia autonoma."
    });
  }

  if (hasPattern(`${note.assessment}\n${note.plan}`, patientDirectedPatterns)) {
    issues.push({
      field: "plan",
      code: "patient_directed_instruction",
      message: "A nota contem instrucao direta ao paciente."
    });
  }

  return issues;
}

export function assertClinicalNoteIsSafe(note: ClinicalNote) {
  const issues = findClinicalSafetyIssues(note);

  if (issues.length) {
    throw new ClinicalSafetyError(issues);
  }

  return note;
}

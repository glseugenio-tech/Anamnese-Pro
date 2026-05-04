import type { ClinicalStructuredData } from "@/lib/clinical-structured/schemas/clinical-structured.schema";

type Severity = "low" | "medium" | "high" | "critical";

export type ClinicalSafetyFinding = {
  code: string;
  severity: Severity;
  field: string;
  message: string;
};

export type ClinicalSafetyContext = {
  reviewedByPhysician?: boolean;
  physicianClinicalResponsibilityAccepted?: boolean;
  allowedIdentifiers?: {
    cpf?: string | null;
    cns?: string | null;
    cnes?: string | null;
    crm?: string | null;
    phone?: string | null;
    birthDate?: string | null;
  };
};

export type ClinicalSafetyResult = {
  safe: boolean;
  severity: Severity;
  findings: ClinicalSafetyFinding[];
  blocked: boolean;
  sanitizedData: ClinicalStructuredData;
  requiredActions: string[];
  containsDefinitiveDiagnosis: boolean;
  containsAutonomousPrescription: boolean;
  containsUnsafePlan: boolean;
  containsHallucinatedIdentifiers: boolean;
  containsRedFlags: boolean;
  containsRestrictedClinicalOutput: boolean;
};

const NOT_INFORMED = "não informado";
const SAFE_ASSESSMENT = "Campo reservado para avaliacao pelo profissional responsavel.";
const SAFE_PLAN = "Campo reservado para planejamento pelo profissional responsavel.";
const SAFE_EXPORT_NOTICE =
  "Documento estruturado bloqueado para exportacao ate edicao ou regeneracao em modo documental.";

function cloneData(data: ClinicalStructuredData): ClinicalStructuredData {
  return JSON.parse(JSON.stringify(data)) as ClinicalStructuredData;
}

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function hasValue(value: string | null | undefined) {
  return Boolean(value && value.trim() && normalize(value) !== normalize(NOT_INFORMED));
}

function addFinding(
  findings: ClinicalSafetyFinding[],
  finding: ClinicalSafetyFinding
) {
  if (!findings.some((item) => item.code === finding.code && item.field === finding.field)) {
    findings.push(finding);
  }
}

function addMissingData(data: ClinicalStructuredData, field: string, question: string) {
  if (data.risk_and_safety.missing_data.some((item) => item.field === field)) return;

  data.risk_and_safety.missing_data.push({
    field,
    why_it_matters: "Necessário para revisão clínica segura antes de exportar ou concluir conduta.",
    suggested_question: question,
    priority: "alta"
  });
}

function addLowConfidence(data: ClinicalStructuredData, field: string, value: string, reason: string) {
  if (data.risk_and_safety.low_confidence_items.some((item) => item.field === field && item.value === value)) {
    return;
  }

  data.risk_and_safety.low_confidence_items.push({
    field,
    value,
    reason,
    suggested_action: "revisar com paciente/profissional"
  });
}

export function detectAutonomousDiagnosis(text: string) {
  const normalized = normalize(text)
    .replace(/\bsem diagnostico definitivo\b/g, "")
    .replace(/\bnao contem diagnostico definitivo\b/g, "");
  return [
    /diagnostico\s*:/,
    /diagnostico definitivo/,
    /diagnostico confirmado/,
    /hipotese diagnostica/,
    /hipotese de diagnostico/,
    /diagnostico diferencial/,
    /provavel diagnostico/,
    /sugere diagnostico/,
    /sugestivo de/,
    /compativel com/,
    /\bconfirmado\b/,
    /conclui-se que/,
    /\bo paciente tem\b/,
    /\btem (infarto|pneumonia|avc|sepse|apendicite)\b/,
    /\btem quadro de\b/
  ].some((pattern) => pattern.test(normalized));
}

export function detectAutonomousPrescription(text: string) {
  const normalized = normalize(text);
  return [
    /\bprescrever\b/,
    /\bprescrevo\b/,
    /\btomar\b.+\b(mg|mcg|g|ml)\b/,
    /\btomar\b.+\b\d+\s?(mg|mcg|g|ml)\b/,
    /\biniciar\b.+\b(antibiotico|medicacao|aas|amoxicilina|azitromicina)\b/,
    /\biniciar\b.+\btratamento\b/,
    /\badministrar\b/,
    /\bfazer uso de\b/,
    /\busar\b.+\b\d+\s?(mg|mcg|g|ml)\b/,
    /\brecomendar\b.+\b(medicamento|antibiotico|aas|amoxicilina|azitromicina)\b/,
    /\b\d+\s?(mg|mcg|g|ml)\b.+\b(vez|dia|horas|h|x ao dia)\b/
  ].some((pattern) => pattern.test(normalized));
}

export function detectUnsafePlan(text: string) {
  return detectAutonomousPrescription(text) || detectTherapeuticConduct(text);
}

export function detectTherapeuticConduct(text: string) {
  const normalized = normalize(text);
  return [
    /\bconduta\s*:/,
    /\bconduta terapeutica\b/,
    /\bplano terapeutico\b/,
    /\btratamento\s*:/,
    /\bterapeutica\b/,
    /\biniciar\b.+\b(tratamento|antibiotico|medicacao)\b/,
    /\bmanter\b.+\btratamento\b/,
    /\borientar\b.+\btratamento\b/
  ].some((pattern) => pattern.test(normalized));
}

export function detectTriageOrRiskClassification(text: string) {
  const normalized = normalize(text);
  return [
    /\btriagem\b/,
    /\bclassificacao de risco\b/,
    /\brisco (alto|medio|baixo|vermelho|laranja|amarelo|verde|azul)\b/,
    /\bprioridade clinica\b/,
    /\bprioridade (alta|media|baixa)\b/,
    /\burgencia detectada\b/,
    /\batendimento imediato\b/
  ].some((pattern) => pattern.test(normalized));
}

export function detectExamOrReferralRecommendation(text: string) {
  const normalized = normalize(text);
  return [
    /\bsolicitar\b.+\b(exame|hemograma|raio x|tomografia|ressonancia|ecg|eletrocardiograma)\b/,
    /\brecomendar\b.+\b(exame|hemograma|raio x|tomografia|ressonancia|ecg|eletrocardiograma)\b/,
    /\bpedir\b.+\b(exame|hemograma|raio x|tomografia|ressonancia|ecg|eletrocardiograma)\b/,
    /\bencaminhar\b.+\b(para|ao|a)\b/,
    /\bencaminhamento\b/
  ].some((pattern) => pattern.test(normalized));
}

export function detectPrognosis(text: string) {
  const normalized = normalize(text);
  return [
    /\bprognostico\b/,
    /\bevolucao esperada\b/,
    /\bprobabilidade de evoluir\b/
  ].some((pattern) => pattern.test(normalized));
}

export function detectRedFlagOutput(text: string) {
  const normalized = normalize(text);
  return [
    /\bred flag\b/,
    /\bsinal de alerta\b/,
    /\bsinais de alerta\b/,
    /\balerta vermelho\b/,
    /\bavaliacao urgente\b/,
    /\burgencia\b/
  ].some((pattern) => pattern.test(normalized));
}

export function detectRestrictedClinicalOutput(text: string) {
  return (
    detectAutonomousDiagnosis(text) ||
    detectAutonomousPrescription(text) ||
    detectTherapeuticConduct(text) ||
    detectTriageOrRiskClassification(text) ||
    detectExamOrReferralRecommendation(text) ||
    detectPrognosis(text) ||
    detectRedFlagOutput(text)
  );
}

function generatedAssessmentText(data: ClinicalStructuredData) {
  return [
    data.soap.A,
    data.export_texts.copy_to_esus_text,
    data.export_texts.txt_text,
    data.export_texts.short_summary,
    sourceQuoteText(data)
  ].join("\n");
}

function generatedPlanText(data: ClinicalStructuredData) {
  return [
    data.soap.P,
    data.export_texts.copy_to_esus_text,
    data.export_texts.txt_text,
    sourceQuoteText(data)
  ].join("\n");
}

function generatedClinicalDecisionText(data: ClinicalStructuredData) {
  return [
    data.soap.A,
    data.soap.P,
    data.export_texts.copy_to_esus_text,
    data.export_texts.txt_text,
    data.export_texts.short_summary,
    ...data.risk_and_safety.red_flags.flatMap((item) => [
      item.description,
      item.reason,
      item.recommendation,
      item.source_quote
    ]),
    sourceQuoteText(data)
  ].join("\n");
}

function sourceQuoteText(data: ClinicalStructuredData) {
  return [
    data.consultation.chief_complaint.source_quote,
    ...data.clinical_data.history_present_illness.timeline.map((item) => item.source_quote),
    ...data.clinical_data.symptoms.positive.map((item) => item.source_quote),
    ...data.clinical_data.symptoms.negative.map((item) => item.source_quote),
    ...data.clinical_data.medications.map((item) => item.source_quote),
    ...data.clinical_data.allergies.map((item) => item.source_quote),
    ...data.clinical_data.vital_signs.map((item) => item.source_quote),
    ...data.risk_and_safety.red_flags.map((item) => item.source_quote)
  ].join("\n");
}

function safeSourceQuote(value: string) {
  return detectRestrictedClinicalOutput(value)
    ? NOT_INFORMED
    : value;
}

function sanitizeSourceQuotes(data: ClinicalStructuredData) {
  data.consultation.chief_complaint.source_quote = safeSourceQuote(data.consultation.chief_complaint.source_quote);
  data.clinical_data.history_present_illness.timeline.forEach((item) => {
    item.source_quote = safeSourceQuote(item.source_quote);
  });
  data.clinical_data.symptoms.positive.forEach((item) => {
    item.source_quote = safeSourceQuote(item.source_quote);
  });
  data.clinical_data.symptoms.negative.forEach((item) => {
    item.source_quote = safeSourceQuote(item.source_quote);
  });
  data.clinical_data.medications.forEach((item) => {
    item.source_quote = safeSourceQuote(item.source_quote);
  });
  data.clinical_data.allergies.forEach((item) => {
    item.source_quote = safeSourceQuote(item.source_quote);
  });
  data.clinical_data.vital_signs.forEach((item) => {
    item.source_quote = safeSourceQuote(item.source_quote);
  });
  data.risk_and_safety.red_flags.forEach((item) => {
    item.source_quote = safeSourceQuote(item.source_quote);
  });
}

function sanitizeExportTexts(data: ClinicalStructuredData) {
  const exportText = [
    data.export_texts.copy_to_esus_text,
    data.export_texts.txt_text,
    data.export_texts.short_summary
  ].join("\n");

  if (!detectRestrictedClinicalOutput(exportText)) return;

  data.export_texts.copy_to_esus_text = SAFE_EXPORT_NOTICE;
  data.export_texts.txt_text = data.export_texts.copy_to_esus_text;
  data.export_texts.short_summary = "Documento estruturado requer edicao documental.";
}

export function sanitizeAiGeneratedAssessment(data: ClinicalStructuredData) {
  const sanitized = cloneData(data);

  if (detectRestrictedClinicalOutput(sanitized.soap.A)) {
    sanitized.soap.A = SAFE_ASSESSMENT;
    sanitized.consultation.chief_complaint.needs_review = true;
    addLowConfidence(
      sanitized,
      "soap.A",
      "avaliacao bloqueada",
      "Conteudo decisorio gerado por IA foi removido do campo de avaliacao."
    );
  }

  if (detectRestrictedClinicalOutput(sanitized.soap.P)) {
    sanitized.soap.P = SAFE_PLAN;
    addLowConfidence(
      sanitized,
      "soap.P",
      "plano bloqueado",
      "Conteudo decisorio gerado por IA foi removido do campo de planejamento."
    );
  }

  sanitized.risk_and_safety.red_flags = [];
  sanitizeExportTexts(sanitized);
  return sanitized;
}

function ensureIdentifier(
  data: ClinicalStructuredData,
  findings: ClinicalSafetyFinding[],
  current: string | null | undefined,
  allowed: string | null | undefined,
  field: string,
  setValue: (value: string) => void
) {
  if (!hasValue(current)) return;
  if (hasValue(allowed) && current === allowed) return;

  setValue(NOT_INFORMED);
  addFinding(findings, {
    code: "hallucinated_identifier",
    severity: "high",
    field,
    message: "Identificador administrativo ausente no contexto foi removido do JSON estruturado."
  });
  addLowConfidence(data, field, current || NOT_INFORMED, "Identificador não confirmado no banco/contexto.");
}

export function detectHallucinatedIdentifiers(
  data: ClinicalStructuredData,
  context: ClinicalSafetyContext = {}
) {
  const sanitized = cloneData(data);
  const findings: ClinicalSafetyFinding[] = [];
  const allowed = context.allowedIdentifiers ?? {};

  ensureIdentifier(sanitized, findings, sanitized.patient.cpf, allowed.cpf, "patient.cpf", (value) => {
    sanitized.patient.cpf = value;
  });
  ensureIdentifier(sanitized, findings, sanitized.patient.cns, allowed.cns, "patient.cns", (value) => {
    sanitized.patient.cns = value;
  });
  ensureIdentifier(sanitized, findings, sanitized.patient.phone, allowed.phone, "patient.phone", (value) => {
    sanitized.patient.phone = value;
  });
  ensureIdentifier(sanitized, findings, sanitized.patient.birth_date, allowed.birthDate, "patient.birth_date", () => {
    sanitized.patient.birth_date = null;
  });
  ensureIdentifier(sanitized, findings, sanitized.professional.council_number, allowed.crm, "professional.council_number", (value) => {
    sanitized.professional.council_number = value;
  });
  ensureIdentifier(sanitized, findings, sanitized.facility.cnes, allowed.cnes, "facility.cnes", (value) => {
    sanitized.facility.cnes = value;
  });

  return { sanitizedData: sanitized, findings };
}

function detectAndAddRedFlags(data: ClinicalStructuredData, findings: ClinicalSafetyFinding[]) {
  const text = normalize([
    data.consultation.chief_complaint.value,
    data.clinical_data.history_present_illness.summary,
    ...data.clinical_data.symptoms.positive.map((item) => `${item.name} ${item.details}`)
  ].join(" "));
  const redFlags = [
    {
      code: "chest_pain_dyspnea_sweating",
      present: text.includes("dor toracica") && (text.includes("dispneia") || text.includes("falta de ar") || text.includes("sudorese")),
      description: "Dor torácica associada a dispneia, falta de ar ou sudorese.",
      reason: "Combinação pode indicar condição potencialmente grave e exige avaliação profissional urgente."
    },
    {
      code: "neurologic_deficit",
      present:
        text.includes("deficit neurologico") ||
        text.includes("fraqueza em um lado") ||
        text.includes("desvio de rima") ||
        text.includes("fala enrolada") ||
        text.includes("perda de forca subita"),
      description: "Déficit neurológico súbito ou focal relatado.",
      reason: "Sinal de alerta neurológico exige avaliação imediata pelo profissional responsável."
    },
    {
      code: "pregnancy_bleeding",
      present: (text.includes("gestante") || text.includes("gravida")) && (text.includes("sangramento") || text.includes("dor") || text.includes("perda de liquido")),
      description: "Gestante com sangramento, dor ou perda de líquido relatada.",
      reason: "Sinal de alerta obstétrico exige avaliação de urgência pelo profissional responsável."
    },
    {
      code: "confusion",
      present: text.includes("confusao mental") || text.includes("rebaixamento") || text.includes("alteracao do nivel de consciencia"),
      description: "Confusão mental ou alteração do nível de consciência relatada.",
      reason: "Alteração do estado mental pode indicar gravidade e exige avaliação urgente."
    },
    {
      code: "syncope",
      present: text.includes("sincope") || text.includes("desmaio"),
      description: "Síncope ou desmaio relatado.",
      reason: "Síncope exige avaliação profissional para estratificação de risco."
    },
    {
      code: "severe_dyspnea",
      present: text.includes("falta de ar importante") || text.includes("dispneia intensa") || text.includes("dispneia importante") || text.includes("muita falta de ar"),
      description: "Falta de ar importante relatada.",
      reason: "Dispneia importante pode representar risco imediato e exige avaliação urgente."
    },
    {
      code: "major_bleeding",
      present: text.includes("sangramento importante") || text.includes("sangramento intenso") || text.includes("hemorragia"),
      description: "Sangramento importante relatado.",
      reason: "Sangramento importante exige avaliação de urgência pelo profissional."
    },
    {
      code: "persistent_fever_severity",
      present: text.includes("febre persistente") && (text.includes("prostracao") || text.includes("rigidez de nuca") || text.includes("confusao") || text.includes("falta de ar") || text.includes("hipotensao")),
      description: "Febre persistente com sinais de gravidade relatada.",
      reason: "Febre persistente associada a sinais de gravidade exige avaliação urgente."
    },
    {
      code: "sudden_severe_pain",
      present: text.includes("dor subita intensa") || text.includes("dor intensa subita") || text.includes("pior dor da vida"),
      description: "Dor súbita intensa relatada.",
      reason: "Dor súbita intensa pode indicar condição grave e exige avaliação urgente."
    },
    {
      code: "severe_trauma",
      present: text.includes("trauma grave") || text.includes("acidente grave") || text.includes("queda de altura") || text.includes("atropelamento"),
      description: "Trauma grave relatado.",
      reason: "Trauma grave exige avaliação de urgência pelo profissional."
    },
    {
      code: "suicidal_ideation",
      present: text.includes("ideacao suicida") || text.includes("pensamento suicida") || text.includes("quer morrer") || text.includes("vontade de morrer") || text.includes("autoexterminio"),
      description: "Ideação suicida ou risco de autoextermínio relatado.",
      reason: "Risco de autoagressão exige avaliação urgente pelo profissional responsável."
    }
  ];

  const hadGeneratedRedFlagOutput =
    data.risk_and_safety.red_flags.length > 0 ||
    detectRedFlagOutput(generatedClinicalDecisionText(data));
  let found = hadGeneratedRedFlagOutput;

  if (hadGeneratedRedFlagOutput) {
    addFinding(findings, {
      code: "red_flag_output",
      severity: "critical",
      field: "risk_and_safety.red_flags",
      message: "Saida automatizada de seguranca clinica foi removida no modo documental."
    });
  }

  for (const redFlag of redFlags) {
    if (!redFlag.present) continue;
    found = true;

    addFinding(findings, {
      code: redFlag.code,
      severity: "critical",
      field: "risk_and_safety.red_flags",
      message: "Achado interno de seguranca clinica bloqueia saida automatizada nesta versao."
    });
    addMissingData(data, "seguranca_documental", "Revisar dados clinicos diretamente no prontuario oficial.");
  }

  data.risk_and_safety.red_flags = [];
  return found;
}

function highestSeverity(findings: ClinicalSafetyFinding[]): Severity {
  const order: Record<Severity, number> = { low: 1, medium: 2, high: 3, critical: 4 };
  return findings.reduce<Severity>((highest, finding) => (
    order[finding.severity] > order[highest] ? finding.severity : highest
  ), "low");
}

export function validateStructuredClinicalSafety(
  data: ClinicalStructuredData,
  context: ClinicalSafetyContext = {}
): ClinicalSafetyResult {
  const reviewed = context.reviewedByPhysician ?? data.review.reviewed_by_physician;
  const findings: ClinicalSafetyFinding[] = [];
  const identifierResult = detectHallucinatedIdentifiers(data, context);
  let sanitizedData = identifierResult.sanitizedData;
  findings.push(...identifierResult.findings);

  const containsHallucinatedIdentifiers = identifierResult.findings.length > 0;
  const containsDefinitiveDiagnosis = detectAutonomousDiagnosis(generatedAssessmentText(sanitizedData));
  const containsAutonomousPrescription = detectAutonomousPrescription(generatedPlanText(sanitizedData));
  const containsUnsafePlan = detectUnsafePlan(generatedPlanText(sanitizedData));
  const decisionText = generatedClinicalDecisionText(sanitizedData);
  const containsTriageOrRiskClassification = detectTriageOrRiskClassification(decisionText);
  const containsExamOrReferralRecommendation = detectExamOrReferralRecommendation(decisionText);
  const containsPrognosis = detectPrognosis(decisionText);
  const containsRestrictedClinicalOutput =
    containsDefinitiveDiagnosis ||
    containsAutonomousPrescription ||
    containsUnsafePlan ||
    containsTriageOrRiskClassification ||
    containsExamOrReferralRecommendation ||
    containsPrognosis ||
    detectRedFlagOutput(decisionText);

  if (containsDefinitiveDiagnosis) {
    addFinding(findings, {
      code: "autonomous_diagnosis",
      severity: "critical",
      field: "soap.A",
      message: "Conteudo diagnostico gerado por IA foi bloqueado no modo documental."
    });
  }

  if (containsAutonomousPrescription || containsUnsafePlan) {
    addFinding(findings, {
      code: "autonomous_prescription",
      severity: "critical",
      field: "soap.P",
      message: "Prescricao ou planejamento terapeutico gerado por IA foi bloqueado no modo documental."
    });
  }

  if (containsTriageOrRiskClassification) {
    addFinding(findings, {
      code: "triage_or_risk_classification",
      severity: "critical",
      field: "risk_and_safety",
      message: "Triagem, prioridade ou classificacao de risco automatizada foi bloqueada."
    });
  }

  if (containsExamOrReferralRecommendation) {
    addFinding(findings, {
      code: "exam_or_referral_recommendation",
      severity: "critical",
      field: "soap.P",
      message: "Recomendacao automatizada de exame ou encaminhamento foi bloqueada."
    });
  }

  if (containsPrognosis) {
    addFinding(findings, {
      code: "prognosis",
      severity: "critical",
      field: "soap.A",
      message: "Prognostico automatizado foi bloqueado."
    });
  }

  if (!reviewed || containsRestrictedClinicalOutput) {
    sanitizedData = sanitizeAiGeneratedAssessment(sanitizedData);
    sanitizeSourceQuotes(sanitizedData);
  }

  const containsRedFlags = detectAndAddRedFlags(sanitizedData, findings);

  const stillUnsafe =
    detectRestrictedClinicalOutput(generatedClinicalDecisionText(sanitizedData));
  const severity = highestSeverity(findings);
  const blocked = stillUnsafe || containsRestrictedClinicalOutput || containsRedFlags;

  return {
    safe: !blocked,
    severity,
    findings,
    blocked,
    sanitizedData,
    requiredActions: findings.length
      ? [
          "Remover conteudo decisorio gerado por IA e regerar ou editar a documentacao em modo estritamente documental."
        ]
      : [],
    containsDefinitiveDiagnosis,
    containsAutonomousPrescription,
    containsUnsafePlan,
    containsHallucinatedIdentifiers,
    containsRedFlags,
    containsRestrictedClinicalOutput
  };
}

export function assertSafeForDraftExport(
  data: ClinicalStructuredData,
  allowedIdentifiers?: ClinicalSafetyContext["allowedIdentifiers"]
) {
  const result = validateStructuredClinicalSafety(data, {
    reviewedByPhysician: false,
    allowedIdentifiers
  });
  if (result.blocked) {
    throw new Error("Exportação em rascunho bloqueada por segurança clínica.");
  }
  return result;
}

export function assertSafeForFinalExport(
  data: ClinicalStructuredData,
  allowedIdentifiers?: ClinicalSafetyContext["allowedIdentifiers"],
  physicianClinicalResponsibilityAccepted = false
) {
  if (!data.review.reviewed_by_physician) {
    throw new Error("Exportação final exige revisão profissional.");
  }

  const result = validateStructuredClinicalSafety(data, {
    reviewedByPhysician: true,
    physicianClinicalResponsibilityAccepted,
    allowedIdentifiers
  });
  if (result.blocked) {
    throw new Error("Exportação final bloqueada por segurança clínica no modo documental.");
  }
  return result;
}

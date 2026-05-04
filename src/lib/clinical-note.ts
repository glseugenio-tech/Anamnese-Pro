import { z } from "zod";
import { clinicalSpecialtyIds } from "@/lib/clinical-templates";
import { AI_REVIEW_NOTICE, INFERENCE_REVIEW_NOTICE } from "@/lib/constants";

// LEGACY — disabled in documentation pilot mode for AI-generated clinical notes.
// The schemas remain for manually reviewed consultation editing and compatibility.

export const clinicalNoteSchema = z.object({
  subjective: z.string().min(1),
  objective: z.string().min(1),
  assessment: z.string().min(1),
  plan: z.string().min(1),
  uncertainties: z.array(z.string()),
  missingInformation: z.array(z.string()),
  suggestedQuestions: z.array(z.string()),
  missingDataChecklist: z.array(z.string()),
  aiNotice: z.literal(AI_REVIEW_NOTICE)
});

export type ClinicalNote = z.infer<typeof clinicalNoteSchema>;

export const generatedClinicalNoteSchema = z.object({
  subjective: z.string().min(1),
  objective: z.string().min(1),
  assessment: z.string().min(1),
  plan: z.string().min(1),
  uncertainties: z.array(z.string()),
  missingInformation: z.array(z.string()),
  suggestedQuestions: z.array(z.string()),
  missingDataChecklist: z.array(z.string()),
  aiNotice: z.string().min(1)
});

export const clinicalSpecialtySchema = z.enum(clinicalSpecialtyIds);

export const consultationPayloadSchema = z.object({
  patientName: z.string().trim().max(120).optional().or(z.literal("")),
  patientAge: z.string().trim().max(40).optional().or(z.literal("")),
  patientSex: z.enum(["FEMALE", "MALE", "OTHER", "NOT_INFORMED"]).default("NOT_INFORMED"),
  chiefComplaint: z.string().trim().max(280).optional().or(z.literal("")),
  specialty: clinicalSpecialtySchema.default("clinica_medica"),
  transcript: z.string().trim().min(1, "Transcricao obrigatoria."),
  subjective: z.string().trim().min(1, "Campo S obrigatorio."),
  objective: z.string().trim().min(1, "Campo O obrigatorio."),
  assessment: z.string().trim().min(1, "Campo A obrigatorio."),
  plan: z.string().trim().min(1, "Campo P obrigatorio."),
  uncertainties: z.array(z.string()).default([]),
  missingInformation: z.array(z.string()).default([]),
  suggestedQuestions: z.array(z.string()).default([]),
  missingDataChecklist: z.array(z.string()).default([]),
  aiNotice: z.literal(AI_REVIEW_NOTICE).default(AI_REVIEW_NOTICE)
});

export function buildClinicalSystemPrompt() {
  return [
    "LEGACY — disabled in documentation pilot mode.",
    "Voce e um assistente de documentacao clinica para profissionais no Brasil.",
    "Organize relato leigo em rascunho documental revisavel, sem output decisional.",
    "Regras obrigatorias:",
    "- Nao gere diagnostico, hipotese diagnostica ou diagnostico diferencial.",
    "- Nao prescreva.",
    "- Nao gere conduta terapeutica, triagem, classificacao de risco, red flags como saida clinica, prognostico, recomendacao de exame ou encaminhamento.",
    "- Nao invente dados ausentes.",
    "- Marque informacoes ausentes ou incertas como 'nao informado'.",
    `- Marque qualquer inferencia como '${INFERENCE_REVIEW_NOTICE}'.`,
    "- Use linguagem objetiva e revisavel por profissional.",
    "- Em Avaliacao, escreva somente 'Campo reservado para avaliacao do profissional responsavel.'.",
    "- Em Plano, escreva somente 'Campo reservado para plano do profissional responsavel.'.",
    "- Use o template da especialidade apenas como guia de estrutura documental e lacunas.",
    "- Perguntas complementares devem ser apenas documentais, nunca conclusoes.",
    `- Sempre inclua exatamente o aviso: ${AI_REVIEW_NOTICE}`
  ].join("\n");
}

export function normalizeClinicalNote(note: z.infer<typeof generatedClinicalNoteSchema>): ClinicalNote {
  return {
    subjective: note.subjective || "nao informado",
    objective: note.objective || "nao informado",
    assessment: note.assessment || "nao informado",
    plan: note.plan || "nao informado",
    uncertainties: note.uncertainties?.length ? note.uncertainties : ["nao informado"],
    missingInformation: note.missingInformation?.length ? note.missingInformation : ["nao informado"],
    suggestedQuestions: note.suggestedQuestions?.length
      ? note.suggestedQuestions
      : ["nao informado"],
    missingDataChecklist: note.missingDataChecklist?.length
      ? note.missingDataChecklist
      : ["nao informado"],
    aiNotice: AI_REVIEW_NOTICE
  };
}

export function formatSoap(note: ClinicalNote) {
  return [
    `S - Subjetivo / HDA\n${note.subjective}`,
    `O - Objetivo\n${note.objective}`,
    `A - Avaliacao clinica provisoria\n${note.assessment}`,
    `P - Plano sugerido para revisao\n${note.plan}`,
    note.uncertainties.length
      ? `Informacoes incertas\n${note.uncertainties.map((item) => `- ${item}`).join("\n")}`
      : "Informacoes incertas\n- nao informado",
    note.missingInformation.length
      ? `Informacoes nao informadas\n${note.missingInformation.map((item) => `- ${item}`).join("\n")}`
      : "Informacoes nao informadas\n- nao informado",
    note.suggestedQuestions.length
      ? `Perguntas complementares sugeridas\n${note.suggestedQuestions.map((item) => `- ${item}`).join("\n")}`
      : "Perguntas complementares sugeridas\n- nao informado",
    note.missingDataChecklist.length
      ? `Checklist de lacunas\n${note.missingDataChecklist.map((item) => `- ${item}`).join("\n")}`
      : "Checklist de lacunas\n- nao informado",
    note.aiNotice
  ].join("\n\n");
}

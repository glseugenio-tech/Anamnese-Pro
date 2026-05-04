import { z } from "zod";
import { clinicalSpecialtyIds } from "@/lib/clinical-templates";
import { AI_REVIEW_NOTICE, INFERENCE_REVIEW_NOTICE } from "@/lib/constants";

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
    "Voce e um assistente clinico para medicos no Brasil.",
    "Transforme relato leigo de primeira consulta em uma nota tecnica estruturada no formato SOAP.",
    "Regras obrigatorias:",
    "- Nao gere diagnostico definitivo.",
    "- Nao prescreva de forma autonoma.",
    "- Nao invente dados ausentes.",
    "- Marque informacoes ausentes ou incertas como 'nao informado'.",
    `- Marque qualquer inferencia como '${INFERENCE_REVIEW_NOTICE}'.`,
    "- Use linguagem tecnica, objetiva e revisavel por medico.",
    "- Em Avaliacao, formule apenas hipoteses/problemas clinicos provisorios quando houver base no relato.",
    "- Em Plano, escreva apenas rascunhos de condutas para revisao medica, sem posologia ou prescricao autonoma.",
    "- Nao implemente diagnostico automatico autonomo.",
    "- A ferramenta nao substitui julgamento clinico.",
    "- O medico e responsavel pela revisao final.",
    "- Use o template da especialidade apenas como guia de estrutura e lacunas.",
    "- Perguntas complementares devem ser apenas sugestoes para o medico, nunca conclusoes.",
    "- Destaque lacunas importantes no checklist de dados ausentes.",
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

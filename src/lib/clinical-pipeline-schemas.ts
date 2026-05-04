import { z } from "zod";

export const clinicalEntityConfidenceSchema = z.enum(["alta", "média", "baixa"]);
export const clinicalPrioritySchema = z.enum(["baixa", "média", "alta"]);

export const speakerSegmentSchema = z.object({
  speaker: z.string().default("nao informado"),
  start_seconds: z.number().nonnegative().optional(),
  end_seconds: z.number().nonnegative().optional(),
  text: z.string().default("nao informado")
});

export const rawTranscriptionSchema = z.object({
  transcript_raw: z.string().min(1),
  language: z.string().default("nao informado"),
  duration_seconds: z.number().int().nonnegative().default(0),
  speaker_segments: z.array(speakerSegmentSchema).default([]),
  transcription_confidence: z.number().min(0).max(1).nullable().optional()
});

export const transcriptCleaningSchema = z.object({
  transcript_clean: z.string().min(1)
});

export const clinicalEntitySchema = z.object({
  value: z.string().default("nao informado"),
  source_quote: z.string().default("nao informado"),
  confidence: clinicalEntityConfidenceSchema.default("baixa"),
  needs_review: z.boolean().default(true),
  missing: z.boolean().default(true)
});

export const clinicalEntitiesSchema = z.object({
  queixa_principal: clinicalEntitySchema,
  inicio: clinicalEntitySchema,
  duracao: clinicalEntitySchema,
  localizacao: clinicalEntitySchema,
  intensidade: clinicalEntitySchema,
  caracteristicas_dor_sintoma: z.array(clinicalEntitySchema).default([]),
  fatores_melhora: z.array(clinicalEntitySchema).default([]),
  fatores_piora: z.array(clinicalEntitySchema).default([]),
  sintomas_associados: z.array(clinicalEntitySchema).default([]),
  sintomas_negados_relevantes: z.array(clinicalEntitySchema).default([]),
  antecedentes_pessoais: z.array(clinicalEntitySchema).default([]),
  antecedentes_familiares: z.array(clinicalEntitySchema).default([]),
  alergias: z.array(clinicalEntitySchema).default([]),
  medicamentos_em_uso: z.array(clinicalEntitySchema).default([]),
  habitos: z.array(clinicalEntitySchema).default([]),
  sinais_vitais_mencionados: z.array(clinicalEntitySchema).default([]),
  exames_realizados: z.array(clinicalEntitySchema).default([]),
  condutas_ja_feitas: z.array(clinicalEntitySchema).default([]),
  red_flags: z.array(clinicalEntitySchema).default([]),
  contexto_psicossocial: z.array(clinicalEntitySchema).default([])
});

export const clinicalOrganizationSchema = z.object({
  identificacao: z.string().default("nao informado"),
  queixa_principal: z.string().default("nao informado"),
  hda: z.string().default("nao informado"),
  revisao_sistemas_direcionada: z.string().default("nao informado"),
  antecedentes: z.string().default("nao informado"),
  medicamentos: z.string().default("nao informado"),
  alergias: z.string().default("nao informado"),
  habitos: z.string().default("nao informado"),
  exame_objetivo_relatado: z.string().default("nao informado"),
  exames_previos: z.string().default("nao informado"),
  lacunas: z.array(z.string()).default([])
});

export const soapNotePipelineSchema = z.object({
  S: z.string().default("nao informado"),
  O: z.string().default("nao informado"),
  A: z.string().default("nao informado"),
  P: z.string().default("nao informado")
});

export const clinicalGapSchema = z.object({
  dado_faltante: z.string(),
  relevancia_clinica: z.string(),
  pergunta_sugerida: z.string(),
  prioridade: clinicalPrioritySchema
});

export const clinicalGapsSchema = z.object({
  lacunas: z.array(clinicalGapSchema).default([])
});

export const complementaryQuestionsSchema = z.object({
  alta: z.array(z.string()).default([]),
  média: z.array(z.string()).default([]),
  baixa: z.array(z.string()).default([])
});

export const clinicalPipelineResultSchema = z.object({
  raw_transcription: rawTranscriptionSchema,
  cleaning: transcriptCleaningSchema,
  entities: clinicalEntitiesSchema,
  organization: clinicalOrganizationSchema,
  soap: soapNotePipelineSchema,
  gaps: clinicalGapsSchema,
  complementary_questions: complementaryQuestionsSchema
});

export type RawTranscription = z.infer<typeof rawTranscriptionSchema>;
export type TranscriptCleaning = z.infer<typeof transcriptCleaningSchema>;
export type ClinicalEntity = z.infer<typeof clinicalEntitySchema>;
export type ClinicalEntities = z.infer<typeof clinicalEntitiesSchema>;
export type ClinicalOrganization = z.infer<typeof clinicalOrganizationSchema>;
export type SoapNotePipeline = z.infer<typeof soapNotePipelineSchema>;
export type ClinicalGap = z.infer<typeof clinicalGapSchema>;
export type ClinicalGaps = z.infer<typeof clinicalGapsSchema>;
export type ComplementaryQuestions = z.infer<typeof complementaryQuestionsSchema>;
export type ClinicalPipelineResult = z.infer<typeof clinicalPipelineResultSchema>;

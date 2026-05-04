import "server-only";

import { zodTextFormat } from "openai/helpers/zod";
import { DEFAULT_CLINICAL_MODEL } from "@/lib/constants";
import {
  CLINICAL_PIPELINE_PROMPT_VERSION,
  CLINICAL_PIPELINE_PROMPTS,
  CLINICAL_PIPELINE_SYSTEM_PROMPT
} from "@/lib/clinical-ai-prompts";
import {
  clinicalEntitiesSchema,
  clinicalGapsSchema,
  clinicalOrganizationSchema,
  clinicalPipelineResultSchema,
  complementaryQuestionsSchema,
  rawTranscriptionSchema,
  soapNotePipelineSchema,
  transcriptCleaningSchema,
  type ClinicalEntities,
  type ClinicalGaps,
  type ClinicalOrganization,
  type ClinicalPipelineResult,
  type ComplementaryQuestions,
  type RawTranscription,
  type SoapNotePipeline,
  type TranscriptCleaning
} from "@/lib/clinical-pipeline-schemas";
import type { ClinicalSpecialtyId } from "@/lib/clinical-templates";
import { getOpenAIClient } from "@/lib/openai";

type PipelineContext = {
  patientName?: string;
  patientAge?: string;
  specialty?: ClinicalSpecialtyId;
  chiefComplaint?: string;
};

type RunClinicalPipelineInput = PipelineContext & {
  transcriptRaw: string;
  language?: string;
  durationSeconds?: number;
  speakerSegments?: RawTranscription["speaker_segments"];
  transcriptionConfidence?: number | null;
};

async function parseStructured<T>({
  prompt,
  payload,
  schema,
  schemaName
}: {
  prompt: string;
  payload: unknown;
  schema: Parameters<typeof zodTextFormat>[0];
  schemaName: string;
}): Promise<T> {
  const openai = getOpenAIClient();
  const response = await openai.responses.parse({
    model: DEFAULT_CLINICAL_MODEL,
    input: [
      {
        role: "system",
        content: CLINICAL_PIPELINE_SYSTEM_PROMPT
      },
      {
        role: "user",
        content: [prompt, "", "Entrada JSON:", JSON.stringify(payload, null, 2)].join("\n")
      }
    ],
    text: {
      format: zodTextFormat(schema, schemaName)
    }
  });

  if (!response.output_parsed) {
    throw new Error(`A IA nao retornou saida estruturada para ${schemaName}.`);
  }

  return response.output_parsed as T;
}

export function buildRawTranscriptionStage({
  transcriptRaw,
  language,
  durationSeconds,
  speakerSegments,
  transcriptionConfidence
}: RunClinicalPipelineInput): RawTranscription {
  return rawTranscriptionSchema.parse({
    transcript_raw: transcriptRaw,
    language: language || "nao informado",
    duration_seconds: durationSeconds ?? 0,
    speaker_segments: speakerSegments ?? [],
    transcription_confidence: transcriptionConfidence ?? null
  });
}

export async function cleanTranscriptStage(
  rawTranscription: RawTranscription
): Promise<TranscriptCleaning> {
  return parseStructured<TranscriptCleaning>({
    prompt: CLINICAL_PIPELINE_PROMPTS.cleanTranscript,
    payload: rawTranscription,
    schema: transcriptCleaningSchema,
    schemaName: "transcript_cleaning"
  });
}

export async function extractClinicalEntitiesStage({
  cleaning,
  context
}: {
  cleaning: TranscriptCleaning;
  context: PipelineContext;
}): Promise<ClinicalEntities> {
  return parseStructured<ClinicalEntities>({
    prompt: CLINICAL_PIPELINE_PROMPTS.extractEntities,
    payload: { ...context, transcript_clean: cleaning.transcript_clean },
    schema: clinicalEntitiesSchema,
    schemaName: "clinical_entities"
  });
}

export async function organizeClinicalDataStage({
  entities,
  context
}: {
  entities: ClinicalEntities;
  context: PipelineContext;
}): Promise<ClinicalOrganization> {
  return parseStructured<ClinicalOrganization>({
    prompt: CLINICAL_PIPELINE_PROMPTS.organizeClinicalData,
    payload: { ...context, entities },
    schema: clinicalOrganizationSchema,
    schemaName: "clinical_organization"
  });
}

export async function generateSoapStage({
  organization,
  entities,
  context
}: {
  organization: ClinicalOrganization;
  entities: ClinicalEntities;
  context: PipelineContext;
}): Promise<SoapNotePipeline> {
  return parseStructured<SoapNotePipeline>({
    prompt: CLINICAL_PIPELINE_PROMPTS.generateSoap,
    payload: { ...context, organization, entities },
    schema: soapNotePipelineSchema,
    schemaName: "soap_note_pipeline"
  });
}

export async function generateGapsStage({
  organization,
  entities,
  soap
}: {
  organization: ClinicalOrganization;
  entities: ClinicalEntities;
  soap: SoapNotePipeline;
}): Promise<ClinicalGaps> {
  return parseStructured<ClinicalGaps>({
    prompt: CLINICAL_PIPELINE_PROMPTS.generateGaps,
    payload: { organization, entities, soap },
    schema: clinicalGapsSchema,
    schemaName: "clinical_gaps"
  });
}

export async function generateComplementaryQuestionsStage(
  gaps: ClinicalGaps
): Promise<ComplementaryQuestions> {
  return parseStructured<ComplementaryQuestions>({
    prompt: CLINICAL_PIPELINE_PROMPTS.generateQuestions,
    payload: gaps,
    schema: complementaryQuestionsSchema,
    schemaName: "complementary_questions"
  });
}

export async function runClinicalAiPipeline(
  input: RunClinicalPipelineInput
): Promise<{
  model: string;
  promptVersion: string;
  pipeline: ClinicalPipelineResult;
}> {
  const context: PipelineContext = {
    patientName: input.patientName,
    patientAge: input.patientAge,
    specialty: input.specialty,
    chiefComplaint: input.chiefComplaint
  };
  const rawTranscription = buildRawTranscriptionStage(input);
  const cleaning = await cleanTranscriptStage(rawTranscription);
  const entities = await extractClinicalEntitiesStage({ cleaning, context });
  const organization = await organizeClinicalDataStage({ entities, context });
  const soap = await generateSoapStage({ organization, entities, context });
  const gaps = await generateGapsStage({ organization, entities, soap });
  const complementaryQuestions = await generateComplementaryQuestionsStage(gaps);
  const pipeline = clinicalPipelineResultSchema.parse({
    raw_transcription: rawTranscription,
    cleaning,
    entities,
    organization,
    soap,
    gaps,
    complementary_questions: complementaryQuestions
  });

  return {
    model: DEFAULT_CLINICAL_MODEL,
    promptVersion: CLINICAL_PIPELINE_PROMPT_VERSION,
    pipeline
  };
}

export function pipelineSoapToClinicalNote(pipeline: ClinicalPipelineResult) {
  return {
    subjective: pipeline.soap.S || "nao informado",
    objective: pipeline.soap.O || "nao informado",
    assessment: pipeline.soap.A || "nao informado",
    plan: pipeline.soap.P || "nao informado",
    uncertainties: ["inferências devem ser revisadas pelo médico"],
    missingInformation: pipeline.gaps.lacunas.length
      ? pipeline.gaps.lacunas.map((gap) => gap.dado_faltante)
      : ["nao informado"],
    suggestedQuestions: [
      ...pipeline.complementary_questions.alta,
      ...pipeline.complementary_questions.média,
      ...pipeline.complementary_questions.baixa
    ],
    missingDataChecklist: pipeline.gaps.lacunas.length
      ? pipeline.gaps.lacunas.map(
          (gap) => `${gap.dado_faltante}: ${gap.pergunta_sugerida}`
        )
      : ["nao informado"]
  };
}

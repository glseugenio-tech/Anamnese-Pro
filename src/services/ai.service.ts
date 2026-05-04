import "server-only";

// LEGACY — disabled in documentation pilot mode.
// Active pilot routes must use structured documentation flows instead of this
// legacy clinical-note generator.

import { AI_REVIEW_NOTICE } from "@/lib/constants";
import { assertClinicalNoteIsSafe } from "@/lib/clinical-safety";
import { normalizeClinicalNote, type ClinicalNote } from "@/lib/clinical-note";
import type { ClinicalSpecialtyId } from "@/lib/clinical-templates";
import { isPilotMode } from "@/lib/pilot";
import {
  pipelineSoapToClinicalNote,
  runClinicalAiPipeline
} from "@/services/clinical-ai.service";
import type { ClinicalPipelineResult } from "@/lib/clinical-pipeline-schemas";

type GenerateClinicalNoteInput = {
  transcript: string;
  patientName?: string;
  patientAge?: string;
  chiefComplaint?: string;
  durationSeconds?: number;
  specialty: ClinicalSpecialtyId;
};

type GenerateClinicalNoteResult = {
  note: ClinicalNote;
  model: string;
  promptVersion: string;
  pipeline: ClinicalPipelineResult;
};

export async function generateStructuredClinicalNote({
  transcript,
  patientName,
  patientAge,
  chiefComplaint,
  durationSeconds,
  specialty
}: GenerateClinicalNoteInput): Promise<GenerateClinicalNoteResult> {
  if (isPilotMode()) {
    throw new Error("LEGACY_GENERATION_DISABLED_IN_DOCUMENTATION_PILOT");
  }

  const result = await runClinicalAiPipeline({
    transcriptRaw: transcript,
    patientName,
    patientAge,
    chiefComplaint,
    durationSeconds,
    specialty
  });

  const generatedNote = pipelineSoapToClinicalNote(result.pipeline);
  const note = normalizeClinicalNote({
    ...generatedNote,
    aiNotice: AI_REVIEW_NOTICE
  });

  assertClinicalNoteIsSafe(note);

  return {
    note,
    model: result.model,
    promptVersion: result.promptVersion,
    pipeline: result.pipeline
  };
}

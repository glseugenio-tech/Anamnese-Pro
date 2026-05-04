import "server-only";

import { DEFAULT_TRANSCRIPTION_MODEL } from "@/lib/constants";
import { getOpenAIClient } from "@/lib/openai";

export const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
export const CLINICAL_TRANSCRIPTION_LANGUAGE = "pt";
export const CLINICAL_TRANSCRIPTION_RESPONSE_LANGUAGE = "pt-BR";
export const CLINICAL_TRANSCRIPTION_PROMPT =
  "Transcreva fielmente em portugues do Brasil uma consulta medica. Preserve termos clinicos, nomes de sintomas, medicamentos, exames, negacoes e incertezas. Nao traduza para outro idioma.";

export async function transcribeClinicalAudio(audio: File) {
  if (audio.size > MAX_AUDIO_BYTES) {
    throw new Error("Audio acima de 25 MB. Grave em partes menores para transcrever.");
  }

  const openai = getOpenAIClient();
  const transcription = await openai.audio.transcriptions.create({
    file: audio,
    model: DEFAULT_TRANSCRIPTION_MODEL,
    language: CLINICAL_TRANSCRIPTION_LANGUAGE,
    prompt: CLINICAL_TRANSCRIPTION_PROMPT,
    response_format: "json"
  });

  return {
    text: transcription.text,
    language: CLINICAL_TRANSCRIPTION_RESPONSE_LANGUAGE,
    model: DEFAULT_TRANSCRIPTION_MODEL
  };
}

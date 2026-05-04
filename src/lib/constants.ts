export const PRODUCT_NAME = "Anamnese Pro";

export const AI_REVIEW_NOTICE =
  "Documento gerado com apoio de IA e sujeito à revisão médica obrigatória. A ferramenta não substitui julgamento clínico, diagnóstico ou conduta médica.";

export const CLINICAL_JUDGMENT_NOTICE =
  "A ferramenta não substitui julgamento clínico.";

export const MEDICAL_REVIEW_NOTICE =
  "O médico é responsável pela revisão final.";

export const INFERENCE_REVIEW_NOTICE =
  "inferência baseada no relato — revisar";

export const DEFAULT_TRANSCRIPTION_MODEL =
  process.env.OPENAI_TRANSCRIPTION_MODEL || "gpt-4o-mini-transcribe";

export const DEFAULT_CLINICAL_MODEL = process.env.OPENAI_CLINICAL_MODEL || "gpt-4o-mini";

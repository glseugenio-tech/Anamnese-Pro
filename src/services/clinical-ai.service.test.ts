import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ClinicalEntities,
  ClinicalGaps,
  ComplementaryQuestions
} from "@/lib/clinical-pipeline-schemas";

const mocks = vi.hoisted(() => ({
  parse: vi.fn()
}));

vi.mock("server-only", () => ({}));

vi.mock("@/lib/openai", () => ({
  getOpenAIClient: () => ({
    responses: {
      parse: mocks.parse
    }
  })
}));

import {
  buildRawTranscriptionStage,
  cleanTranscriptStage,
  pipelineSoapToClinicalNote,
  runClinicalAiPipeline
} from "@/services/clinical-ai.service";

const priorityMedia = "m\u00e9dia";

function entity(value: string, missing = false) {
  return {
    value,
    source_quote: missing ? "nao informado" : value,
    confidence: missing ? "baixa" : "alta",
    needs_review: missing,
    missing
  } as const;
}

const validEntities: ClinicalEntities = {
  queixa_principal: entity("dor toracica"),
  inicio: entity("ha 30 minutos"),
  duracao: entity("30 minutos"),
  localizacao: entity("torax"),
  intensidade: entity("nao informado", true),
  caracteristicas_dor_sintoma: [entity("aperto")],
  fatores_melhora: [],
  fatores_piora: [entity("esforco")],
  sintomas_associados: [entity("dispneia leve")],
  sintomas_negados_relevantes: [entity("nega febre")],
  antecedentes_pessoais: [],
  antecedentes_familiares: [],
  alergias: [entity("nao informado", true)],
  medicamentos_em_uso: [entity("nao informado", true)],
  habitos: [],
  sinais_vitais_mencionados: [],
  exames_realizados: [],
  condutas_ja_feitas: [],
  red_flags: [entity("dor toracica com esforco")],
  contexto_psicossocial: []
};

const cleaning = {
  transcript_clean:
    "Paciente relata dor no peito ha 30 minutos, tipo aperto, piora com esforco."
};

const organization = {
  identificacao: "nao informado",
  queixa_principal: "dor toracica",
  hda: "dor toracica ha 30 minutos, em aperto, com piora ao esforco",
  revisao_sistemas_direcionada: "dispneia leve; nega febre",
  antecedentes: "nao informado",
  medicamentos: "nao informado",
  alergias: "nao informado",
  habitos: "nao informado",
  exame_objetivo_relatado: "nao informado",
  exames_previos: "nao informado",
  lacunas: ["intensidade", "antecedentes cardiovasculares"]
};

const soap = {
  S: "Relato de dor toracica ha 30 minutos, em aperto, com piora ao esforco.",
  O: "Nao informado.",
  A: "Hipoteses a considerar conforme avaliacao medica; sem diagnostico definitivo.",
  P: "Rascunho: complementar anamnese, checar sinais vitais e revisar conduta."
};

const gaps: ClinicalGaps = {
  lacunas: [
    {
      dado_faltante: "intensidade",
      relevancia_clinica: "ajuda a estratificar gravidade do sintoma",
      pergunta_sugerida: "Qual a intensidade da dor de 0 a 10?",
      prioridade: "alta"
    },
    {
      dado_faltante: "antecedentes cardiovasculares",
      relevancia_clinica: "altera avaliacao de risco",
      pergunta_sugerida: "Tem historico de hipertensao, infarto ou arritmia?",
      prioridade: priorityMedia
    }
  ]
};

const questions: ComplementaryQuestions = {
  alta: ["A dor irradia para braco, mandibula ou dorso?"],
  [priorityMedia]: ["Qual a intensidade da dor de 0 a 10?"],
  baixa: ["Ja teve episodio semelhante?"]
};

describe("clinical-ai.service com OpenAI mockado", () => {
  beforeEach(() => {
    mocks.parse.mockReset();
  });

  it("executa o pipeline com resposta estruturada valida", async () => {
    mocks.parse
      .mockResolvedValueOnce({ output_parsed: cleaning })
      .mockResolvedValueOnce({ output_parsed: validEntities })
      .mockResolvedValueOnce({ output_parsed: organization })
      .mockResolvedValueOnce({ output_parsed: soap })
      .mockResolvedValueOnce({ output_parsed: gaps })
      .mockResolvedValueOnce({ output_parsed: questions });

    const result = await runClinicalAiPipeline({
      transcriptRaw: "Paciente relata dor no peito ha 30 minutos.",
      specialty: "cardiologia",
      transcriptionConfidence: 0.94
    });

    expect(result.pipeline.raw_transcription.transcription_confidence).toBe(0.94);
    expect(result.pipeline.entities.queixa_principal.value).toBe("dor toracica");
    expect(result.pipeline.soap.A).toContain("sem diagnostico definitivo");
  });

  it("falha quando a IA nao retorna JSON estruturado", async () => {
    mocks.parse.mockResolvedValueOnce({ output_parsed: null });

    const raw = buildRawTranscriptionStage({
      transcriptRaw: "Paciente relata dor.",
      transcriptionConfidence: 0.8
    });

    await expect(cleanTranscriptStage(raw)).rejects.toThrow("saida estruturada");
  });

  it("preserva baixa confianca da transcricao para revisao", () => {
    const raw = buildRawTranscriptionStage({
      transcriptRaw: "Trecho com audio ruim.",
      transcriptionConfidence: 0.2
    });

    expect(raw.transcription_confidence).toBe(0.2);
  });

  it("propaga falha da IA para a camada de API tratar com fallback amigavel", async () => {
    mocks.parse.mockRejectedValueOnce(new Error("provider timeout"));

    await expect(
      runClinicalAiPipeline({
        transcriptRaw: "Paciente relata dor.",
        specialty: "clinica_medica"
      })
    ).rejects.toThrow("provider timeout");
  });

  it("converte SOAP do pipeline em nota clinica revisavel", () => {
    const note = pipelineSoapToClinicalNote({
      raw_transcription: {
        transcript_raw: "Paciente relata dor.",
        language: "pt-BR",
        duration_seconds: 60,
        speaker_segments: [],
        transcription_confidence: 0.9
      },
      cleaning,
      entities: validEntities,
      organization,
      soap,
      gaps,
      complementary_questions: questions
    });

    expect(note.assessment).toContain("sem diagnostico definitivo");
    expect(note.missingDataChecklist).toContain(
      "intensidade: Qual a intensidade da dor de 0 a 10?"
    );
  });
});

import { describe, expect, it } from "vitest";
import {
  CLINICAL_PIPELINE_PROMPT_VERSION,
  CLINICAL_PIPELINE_PROMPTS,
  CLINICAL_PIPELINE_SYSTEM_PROMPT
} from "@/lib/clinical-ai-prompts";
import {
  clinicalEntitiesSchema,
  clinicalPipelineResultSchema,
  rawTranscriptionSchema
} from "@/lib/clinical-pipeline-schemas";

const confidenceMedia = "m\u00e9dia";
const priorityMedia = "m\u00e9dia";

function entity(value: string, sourceQuote = value, missing = false) {
  return {
    value,
    source_quote: sourceQuote,
    confidence: missing ? "baixa" : "alta",
    needs_review: missing,
    missing
  };
}

function missingEntity() {
  return entity("nao informado", "nao informado", true);
}

describe("pipeline clinico estruturado", () => {
  it("valida a etapa 1 com transcricao bruta e metadados opcionais", () => {
    const parsed = rawTranscriptionSchema.parse({
      transcript_raw:
        "Paciente relata dor no peito ha 30 minutos, piora ao subir escada e nega febre.",
      language: "pt-BR",
      duration_seconds: 84,
      speaker_segments: [
        {
          speaker: "paciente",
          start_seconds: 0,
          end_seconds: 10,
          text: "dor no peito ha 30 minutos"
        }
      ],
      transcription_confidence: 0.91
    });

    expect(parsed.duration_seconds).toBe(84);
    expect(parsed.speaker_segments[0]?.speaker).toBe("paciente");
  });

  it("marca entidades ausentes como nao informado sem inventar dados", () => {
    const parsed = clinicalEntitiesSchema.parse({
      queixa_principal: entity("dor toracica", "dor no peito"),
      inicio: entity("ha 30 minutos", "ha 30 minutos"),
      duracao: missingEntity(),
      localizacao: entity("torax anterior", "dor no peito"),
      intensidade: missingEntity(),
      caracteristicas_dor_sintoma: [entity("piora ao esforco", "piora ao subir escada")],
      fatores_melhora: [],
      fatores_piora: [entity("esforco", "subir escada")],
      sintomas_associados: [],
      sintomas_negados_relevantes: [entity("febre negada", "nega febre")],
      antecedentes_pessoais: [],
      antecedentes_familiares: [],
      alergias: [missingEntity()],
      medicamentos_em_uso: [missingEntity()],
      habitos: [],
      sinais_vitais_mencionados: [],
      exames_realizados: [],
      condutas_ja_feitas: [],
      red_flags: [
        {
          ...entity("dor toracica com esforco", "dor no peito; piora ao subir escada"),
          confidence: confidenceMedia
        }
      ],
      contexto_psicossocial: []
    });

    expect(parsed.intensidade.missing).toBe(true);
    expect(parsed.red_flags[0]?.needs_review).toBe(false);
  });

  it("valida um resultado completo do pipeline com exemplo ficticio", () => {
    const result = clinicalPipelineResultSchema.parse({
      raw_transcription: {
        transcript_raw:
          "Paciente de 58 anos relata dor no peito ha meia hora, piora com esforco, nega febre.",
        language: "pt-BR",
        duration_seconds: 95,
        speaker_segments: [],
        transcription_confidence: null
      },
      cleaning: {
        transcript_clean:
          "Paciente de 58 anos relata dor no peito ha meia hora, com piora ao esforco. Nega febre."
      },
      entities: {
        queixa_principal: entity("dor toracica", "dor no peito"),
        inicio: entity("ha meia hora", "ha meia hora"),
        duracao: entity("aproximadamente 30 minutos", "ha meia hora"),
        localizacao: entity("torax", "dor no peito"),
        intensidade: missingEntity(),
        caracteristicas_dor_sintoma: [],
        fatores_melhora: [],
        fatores_piora: [entity("esforco", "piora com esforco")],
        sintomas_associados: [],
        sintomas_negados_relevantes: [entity("febre negada", "nega febre")],
        antecedentes_pessoais: [],
        antecedentes_familiares: [],
        alergias: [missingEntity()],
        medicamentos_em_uso: [missingEntity()],
        habitos: [],
        sinais_vitais_mencionados: [],
        exames_realizados: [],
        condutas_ja_feitas: [],
        red_flags: [entity("dor toracica aos esforcos", "dor no peito; piora com esforco")],
        contexto_psicossocial: []
      },
      organization: {
        identificacao: "58 anos; demais dados nao informado",
        queixa_principal: "dor toracica",
        hda: "dor toracica ha cerca de 30 minutos, com piora ao esforco",
        revisao_sistemas_direcionada: "nega febre; demais sintomas nao informado",
        antecedentes: "nao informado",
        medicamentos: "nao informado",
        alergias: "nao informado",
        habitos: "nao informado",
        exame_objetivo_relatado: "nao informado",
        exames_previos: "nao informado",
        lacunas: ["intensidade da dor", "dispneia", "sudorese"]
      },
      soap: {
        S: "Relato de dor toracica ha cerca de 30 minutos, piora com esforco.",
        O: "Nao informado.",
        A: "Hipoteses a considerar conforme avaliacao medica; achados exigem revisao.",
        P: "Rascunho: checar sinais vitais e complementar anamnese antes de qualquer conduta."
      },
      gaps: {
        lacunas: [
          {
            dado_faltante: "dispneia",
            relevancia_clinica: "pode alterar estratificacao de risco",
            pergunta_sugerida: "Voce sentiu falta de ar junto com a dor?",
            prioridade: "alta"
          },
          {
            dado_faltante: "intensidade",
            relevancia_clinica: "ajuda a caracterizar gravidade do sintoma",
            pergunta_sugerida: "De 0 a 10, qual a intensidade da dor?",
            prioridade: priorityMedia
          }
        ]
      },
      complementary_questions: {
        alta: ["A dor irradia para braco, mandibula ou dorso?"],
        [priorityMedia]: ["Qual a intensidade da dor de 0 a 10?"],
        baixa: ["Ja teve episodio semelhante antes?"]
      }
    });

    expect(result.gaps.lacunas).toHaveLength(2);
    expect(result.soap.A).toContain("Hipoteses a considerar");
  });

  it("mantem prompts versionados com barreiras clinicas obrigatorias", () => {
    expect(CLINICAL_PIPELINE_PROMPT_VERSION).toMatch(/^clinical-pipeline-v1-/);
    expect(CLINICAL_PIPELINE_SYSTEM_PROMPT).toContain("Nao invente dados ausentes.");
    expect(CLINICAL_PIPELINE_SYSTEM_PROMPT).toContain("Nao feche diagnostico definitivo.");
    expect(CLINICAL_PIPELINE_SYSTEM_PROMPT).toContain("Nao prescreva de forma autonoma.");
    expect(CLINICAL_PIPELINE_PROMPTS.generateSoap).toContain(
      "nunca afirme diagnostico definitivo"
    );
    expect(CLINICAL_PIPELINE_PROMPTS.generateSoap).toContain("Nao prescreva dose");
  });
});

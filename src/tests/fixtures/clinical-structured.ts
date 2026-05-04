import type { ClinicalStructuredData } from "@/lib/clinical-structured/schemas/clinical-structured.schema";

export function makeClinicalStructuredData(
  override: Partial<ClinicalStructuredData> = {}
): ClinicalStructuredData {
  const base: ClinicalStructuredData = {
    schema_version: "clinical_structured_v1",
    document_type: "anamnese_ai_assisted",
    review: {
      ai_generated: true,
      requires_physician_review: true,
      reviewed_by_physician: false,
      reviewed_at: null,
      clinical_responsibility_notice:
        "Documento gerado com apoio de IA e sujeito à revisão obrigatória do profissional de saúde. A ferramenta não substitui julgamento clínico, diagnóstico ou conduta médica."
    },
    patient: {
      name: "Maria",
      age: 42,
      birth_date: null,
      sex: "feminino",
      cns: "não informado",
      cpf: "não informado",
      phone: "não informado"
    },
    professional: {
      name: "Dr. Gabriel",
      council: "CRM",
      council_number: "12345",
      specialty: "Clínica médica"
    },
    facility: {
      name: "Clínica",
      cnes: "não informado",
      municipality: "não informado",
      state: "não informado"
    },
    consultation: {
      consultation_id: "consultation-1",
      date: "2026-05-02T12:00:00.000Z",
      setting: "clínica",
      type: "não informado",
      specialty: "Clínica médica",
      chief_complaint: {
        value: "Dor abdominal",
        source_quote: "Estou com dor abdominal",
        confidence: "alta",
        needs_review: false
      }
    },
    clinical_data: {
      history_present_illness: {
        summary: "Paciente relata dor abdominal há dois dias.",
        timeline: [
          {
            event: "Início da dor abdominal",
            time_reference: "há dois dias",
            source_quote: "há dois dias",
            confidence: "alta"
          }
        ]
      },
      symptoms: {
        positive: [
          {
            name: "dor abdominal",
            details: "há dois dias",
            source_quote: "dor abdominal há dois dias",
            confidence: "alta",
            needs_review: false
          }
        ],
        negative: []
      },
      pain_or_main_symptom_characterization: {
        location: "abdome",
        onset: "há dois dias",
        duration: "dois dias",
        intensity: "não informado",
        quality: "não informado",
        radiation: "não informado",
        aggravating_factors: [],
        relieving_factors: [],
        associated_symptoms: []
      },
      medications: [],
      allergies: [],
      past_medical_history: [],
      family_history: [],
      lifestyle: {
        smoking: "não informado",
        alcohol: "não informado",
        substance_use: "não informado",
        physical_activity: "não informado",
        occupation: "não informado"
      },
      vital_signs: [
        {
          type: "PA",
          value: "120/80",
          source_quote: "pressão 12 por 8",
          confidence: "média"
        }
      ],
      previous_exams: [],
      previous_conducts: []
    },
    risk_and_safety: {
      red_flags: [],
      missing_data: [
        {
          field: "intensidade da dor",
          why_it_matters: "Ajuda a estratificar gravidade.",
          suggested_question: "Qual a intensidade da dor de 0 a 10?",
          priority: "média"
        }
      ],
      low_confidence_items: [
        {
          field: "sinal vital",
          value: "120/80",
          reason: "Relato oral pode estar impreciso.",
          suggested_action: "revisar com paciente/profissional"
        }
      ]
    },
    soap: {
      S: "Dor abdominal há dois dias.",
      O: "PA 120/80 relatada.",
      A: "Quadro abdominal a esclarecer, sem diagnóstico definitivo.",
      P: "Rascunho para revisão profissional.",
      limitations: [
        "Não contém diagnóstico definitivo.",
        "Não contém prescrição autônoma.",
        "Documento sujeito à revisão profissional."
      ]
    },
    export_texts: {
      copy_to_esus_text:
        "QUEIXA PRINCIPAL:\nDor abdominal\n\nHISTÓRIA DA DOENÇA ATUAL:\nPaciente relata dor abdominal há dois dias.\n\nAVISO:\nDocumento gerado com apoio de IA e sujeito à revisão obrigatória do profissional de saúde.",
      txt_text: "Texto TXT",
      short_summary: "Dor abdominal há dois dias."
    },
    metadata: {
      language: "pt-BR",
      ai_model: "gpt-test",
      prompt_version: "clinical_structured_v1.0.0",
      generated_at: "2026-05-02T12:00:00.000Z",
      source: {
        transcript_id: "transcript-1",
        clinical_note_id: "note-1"
      }
    }
  };

  return {
    ...base,
    ...override
  };
}

import type { ClinicalStructuredData } from "@/lib/clinical-structured/schemas/clinical-structured.schema";

export type EsusStructuredPreview = {
  integration_level: "level_2_structured_export_only";
  official_submission: false;
  notice: string;
  mapped_fields: {
    motivo_atendimento: string;
    evolucao: string;
    subjetivo: string;
    objetivo: string;
    avaliacao: string;
    plano: string;
    alergias: string[];
    medicamentos: string[];
    antecedentes: string[];
    sinais_alerta: string[];
    dados_ausentes: string[];
  };
  missing_for_official_integration: string[];
  future_integration_notes: string[];
};

function itemLabel(value: { name?: string; substance?: string; value?: string; details?: string }) {
  return [value.name ?? value.substance ?? value.value, value.details].filter(Boolean).join(" - ");
}

export function mapClinicalStructuredDataToEsusPreview(
  structuredData: ClinicalStructuredData
): EsusStructuredPreview {
  return {
    integration_level: "level_2_structured_export_only",
    official_submission: false,
    notice: "Preview de mapeamento para futura integração. Este objeto não realiza envio ao e-SUS APS.",
    mapped_fields: {
      motivo_atendimento: structuredData.consultation.chief_complaint.value,
      evolucao: structuredData.export_texts.copy_to_esus_text,
      subjetivo: structuredData.soap.S,
      objetivo: structuredData.soap.O,
      avaliacao: structuredData.soap.A,
      plano: structuredData.soap.P,
      alergias: structuredData.clinical_data.allergies.map((allergy) =>
        [allergy.substance, allergy.reaction].filter(Boolean).join(" - ")
      ),
      medicamentos: structuredData.clinical_data.medications.map((medication) =>
        [medication.name, medication.dose, medication.frequency].filter(Boolean).join(" - ")
      ),
      antecedentes: structuredData.clinical_data.past_medical_history.map(itemLabel),
      sinais_alerta: structuredData.risk_and_safety.red_flags.map((flag) => flag.description),
      dados_ausentes: structuredData.risk_and_safety.missing_data.map((item) => item.field)
    },
    missing_for_official_integration: [
      "CNS do paciente, se obrigatório no fluxo",
      "CNES da unidade, se obrigatório no fluxo",
      "identificador oficial do profissional, se obrigatório no fluxo",
      "campos específicos do layout LEDI, conforme versão vigente"
    ],
    future_integration_notes: [
      "Validar versão do LEDI APS aplicável ao município.",
      "Validar ambiente PEC/e-SUS utilizado.",
      "Validar regras de autenticação e transmissão.",
      "Homologar com equipe técnica antes de envio automatizado."
    ]
  };
}

import { z } from "zod";

export const CLINICAL_STRUCTURED_SCHEMA_VERSION = "clinical_structured_v1" as const;

export const notInformedLiteral = z.literal("não informado");
export const confidenceSchema = z.enum(["alta", "média", "baixa"]);
export const prioritySchema = z.enum(["baixa", "média", "alta"]);

const sourceQuoteSchema = z.string().min(1);

const confidenceItemBaseSchema = z.object({
  source_quote: sourceQuoteSchema,
  confidence: confidenceSchema
});

const timelineItemSchema = z.object({
  event: z.string().min(1),
  time_reference: z.string().min(1),
  source_quote: sourceQuoteSchema,
  confidence: confidenceSchema
});

const symptomPositiveSchema = confidenceItemBaseSchema.extend({
  name: z.string().min(1),
  details: z.string().min(1),
  needs_review: z.boolean()
});

const symptomNegativeSchema = confidenceItemBaseSchema.extend({
  name: z.string().min(1)
});

const medicationSchema = confidenceItemBaseSchema.extend({
  name: z.string().min(1),
  dose: z.string().min(1),
  frequency: z.string().min(1),
  needs_review: z.boolean()
});

const allergySchema = confidenceItemBaseSchema.extend({
  substance: z.string().min(1),
  reaction: z.string().min(1)
});

const vitalSignSchema = confidenceItemBaseSchema.extend({
  type: z.enum(["PA", "FC", "FR", "temperatura", "SpO2", "glicemia", "peso", "altura", "outro"]),
  value: z.string().min(1)
});

const genericClinicalItemSchema = confidenceItemBaseSchema.extend({
  value: z.string().min(1),
  details: z.string().min(1).optional(),
  needs_review: z.boolean().optional()
});

const redFlagSchema = z.object({
  description: z.string().min(1),
  reason: z.string().min(1),
  source_quote: sourceQuoteSchema,
  priority: prioritySchema,
  recommendation: z.literal("avaliar urgência pelo profissional responsável")
});

const missingDataSchema = z.object({
  field: z.string().min(1),
  why_it_matters: z.string().min(1),
  suggested_question: z.string().min(1),
  priority: prioritySchema
});

const lowConfidenceItemSchema = z.object({
  field: z.string().min(1),
  value: z.string().min(1),
  reason: z.string().min(1),
  suggested_action: z.literal("revisar com paciente/profissional")
});

export const clinicalStructuredDataSchema = z.object({
  schema_version: z.literal(CLINICAL_STRUCTURED_SCHEMA_VERSION),
  document_type: z.literal("anamnese_ai_assisted"),
  review: z.object({
    ai_generated: z.boolean(),
    requires_physician_review: z.boolean(),
    reviewed_by_physician: z.boolean(),
    reviewed_at: z.string().datetime().nullable(),
    clinical_responsibility_notice: z.string().min(1)
  }),
  patient: z.object({
    name: z.string().min(1),
    age: z.number().int().nonnegative().nullable(),
    birth_date: z.string().nullable(),
    sex: z.enum(["masculino", "feminino", "outro", "não informado"]),
    cns: z.string().min(1),
    cpf: z.string().min(1),
    phone: z.string().min(1)
  }),
  professional: z.object({
    name: z.string().min(1),
    council: z.enum(["CRM", "COREN", "outro", "não informado"]),
    council_number: z.string().min(1),
    specialty: z.string().min(1)
  }),
  facility: z.object({
    name: z.string().min(1),
    cnes: z.string().min(1),
    municipality: z.string().min(1),
    state: z.string().min(1)
  }),
  consultation: z.object({
    consultation_id: z.string().min(1),
    date: z.string().datetime(),
    setting: z.enum(["ubs", "clínica", "telemedicina", "hospital", "outro", "não informado"]),
    type: z.enum([
      "primeira_consulta",
      "retorno",
      "demanda_espontanea",
      "urgencia",
      "acompanhamento",
      "não informado"
    ]),
    specialty: z.string().min(1),
    chief_complaint: confidenceItemBaseSchema.extend({
      value: z.string().min(1),
      needs_review: z.boolean()
    })
  }),
  clinical_data: z.object({
    history_present_illness: z.object({
      summary: z.string().min(1),
      timeline: z.array(timelineItemSchema)
    }),
    symptoms: z.object({
      positive: z.array(symptomPositiveSchema),
      negative: z.array(symptomNegativeSchema)
    }),
    pain_or_main_symptom_characterization: z.object({
      location: z.string().min(1),
      onset: z.string().min(1),
      duration: z.string().min(1),
      intensity: z.string().min(1),
      quality: z.string().min(1),
      radiation: z.string().min(1),
      aggravating_factors: z.array(z.string()),
      relieving_factors: z.array(z.string()),
      associated_symptoms: z.array(z.string())
    }),
    medications: z.array(medicationSchema),
    allergies: z.array(allergySchema),
    past_medical_history: z.array(genericClinicalItemSchema),
    family_history: z.array(genericClinicalItemSchema),
    lifestyle: z.object({
      smoking: z.string().min(1),
      alcohol: z.string().min(1),
      substance_use: z.string().min(1),
      physical_activity: z.string().min(1),
      occupation: z.string().min(1)
    }),
    vital_signs: z.array(vitalSignSchema),
    previous_exams: z.array(genericClinicalItemSchema),
    previous_conducts: z.array(genericClinicalItemSchema)
  }),
  risk_and_safety: z.object({
    red_flags: z.array(redFlagSchema),
    missing_data: z.array(missingDataSchema),
    low_confidence_items: z.array(lowConfidenceItemSchema)
  }),
  soap: z.object({
    S: z.string().min(1),
    O: z.string().min(1),
    A: z.string().min(1),
    P: z.string().min(1),
    limitations: z.array(z.string().min(1)).min(3)
  }),
  export_texts: z.object({
    copy_to_esus_text: z.string().min(1),
    txt_text: z.string().min(1),
    short_summary: z.string().min(1)
  }),
  metadata: z.object({
    language: z.literal("pt-BR"),
    ai_model: z.string().min(1),
    prompt_version: z.string().min(1),
    generated_at: z.string().datetime(),
    source: z.object({
      transcript_id: z.string().min(1),
      clinical_note_id: z.string().min(1)
    })
  })
});

export const clinicalStructuredPatchSchema = z.object({
  data: clinicalStructuredDataSchema,
  changeReason: z.string().trim().max(500).optional()
});

export type ClinicalStructuredData = z.infer<typeof clinicalStructuredDataSchema>;
export type ClinicalStructuredPatch = z.infer<typeof clinicalStructuredPatchSchema>;
export type Confidence = z.infer<typeof confidenceSchema>;
export type Priority = z.infer<typeof prioritySchema>;

export function validateClinicalStructuredData(input: unknown): ClinicalStructuredData {
  return clinicalStructuredDataSchema.parse(input);
}

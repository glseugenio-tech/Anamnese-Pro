import { z } from "zod";

export const loginFormSchema = z.object({
  email: z.string().trim().email("Informe um email profissional valido."),
  password: z.string().min(1, "Informe a senha.")
});

export type LoginFormValues = z.infer<typeof loginFormSchema>;

export const registerFormSchema = z.object({
  name: z.string().trim().min(3, "Informe o nome do medico."),
  email: z.string().trim().email("Informe um email profissional valido."),
  password: z.string().min(6, "Use pelo menos 6 caracteres."),
  organizationName: z.string().trim().min(2, "Informe a organizacao ou consultorio."),
  inviteCode: z
    .string()
    .trim()
    .max(80, "Codigo de convite muito longo.")
    .optional()
    .or(z.literal(""))
});

export type RegisterFormValues = z.infer<typeof registerFormSchema>;

export const pilotOnboardingFormSchema = z.object({
  name: z.string().trim().min(3, "Informe o nome do medico."),
  crm: z.string().trim().min(4, "Informe o CRM.").max(30, "CRM muito longo."),
  specialty: z.string().trim().min(2, "Informe a especialidade.").max(80),
  careType: z.string().trim().min(2, "Informe o tipo de atendimento.").max(120),
  averageConsultationsPerWeek: z.preprocess(
    (value) => (value === "" || value === null ? undefined : value),
    z.coerce.number().int().min(0).max(500).optional()
  ),
  documentationPain: z.string().trim().min(3, "Descreva a principal dor.").max(1000),
  preferredNoteModel: z.string().trim().min(2, "Informe o modelo preferido.").max(120)
});

export type PilotOnboardingFormInput = z.input<typeof pilotOnboardingFormSchema>;
export type PilotOnboardingFormValues = z.infer<typeof pilotOnboardingFormSchema>;

export const pilotFeedbackFormSchema = z.object({
  transcriptionUseful: z.coerce.boolean(),
  soapFaithful: z.coerce.boolean(),
  hadHallucination: z.coerce.boolean(),
  savedTime: z.coerce.boolean(),
  missingFields: z.string().trim().max(1000).optional().or(z.literal("")),
  technicalLanguageAdequate: z.coerce.boolean(),
  usefulnessScore: z.coerce.number().int().min(0).max(10),
  comments: z.string().trim().max(1000).optional().or(z.literal(""))
});

export type PilotFeedbackFormInput = z.input<typeof pilotFeedbackFormSchema>;
export type PilotFeedbackFormValues = z.infer<typeof pilotFeedbackFormSchema>;

export const privacySettingsFormSchema = z.object({
  transcriptRetentionDays: z.coerce.number().int().min(0).max(3650),
  audioRetentionDays: z.coerce.number().int().min(0).max(3650),
  deleteAudioAfterTranscription: z.coerce.boolean().default(true)
});

export type PrivacySettingsFormInput = z.input<typeof privacySettingsFormSchema>;
export type PrivacySettingsFormValues = z.infer<typeof privacySettingsFormSchema>;

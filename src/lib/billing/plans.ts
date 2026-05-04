export type BillingPlanCode = "FREE" | "PRO" | "CLINIC";

export type BillingFeature =
  | "consultation"
  | "txt_export"
  | "pdf_export"
  | "json_export"
  | "advanced_templates"
  | "full_history"
  | "audio_upload"
  | "multi_doctor"
  | "clinic_dashboard"
  | "team_management"
  | "organization_audit";

export type BillingPlanDefinition = {
  code: BillingPlanCode;
  name: string;
  description: string;
  monthlyPriceCents: number;
  currency: "BRL";
  consultationLimit: number | null;
  fairUsePolicy: string | null;
  txtExportEnabled: boolean;
  pdfExportEnabled: boolean;
  jsonExportEnabled: boolean;
  advancedTemplatesEnabled: boolean;
  fullHistoryEnabled: boolean;
  audioUploadEnabled: boolean;
  multiDoctorEnabled: boolean;
  clinicDashboardEnabled: boolean;
  teamManagementEnabled: boolean;
  organizationAuditEnabled: boolean;
};

export const PLAN_DEFINITIONS: BillingPlanDefinition[] = [
  {
    code: "FREE",
    name: "Free",
    description:
      "Plano inicial para testar o fluxo clínico com limite de 5 consultas por mês.",
    monthlyPriceCents: 0,
    currency: "BRL",
    consultationLimit: 5,
    fairUsePolicy: null,
    txtExportEnabled: true,
    pdfExportEnabled: false,
    jsonExportEnabled: false,
    advancedTemplatesEnabled: false,
    fullHistoryEnabled: false,
    audioUploadEnabled: false,
    multiDoctorEnabled: false,
    clinicDashboardEnabled: false,
    teamManagementEnabled: false,
    organizationAuditEnabled: false
  },
  {
    code: "PRO",
    name: "Pro",
    description:
      "Plano individual para médicos com PDF, templates por especialidade, histórico completo e upload.",
    monthlyPriceCents: 9900,
    currency: "BRL",
    consultationLimit: null,
    fairUsePolicy: "Consultas ilimitadas com política de uso justo.",
    txtExportEnabled: true,
    pdfExportEnabled: true,
    jsonExportEnabled: true,
    advancedTemplatesEnabled: true,
    fullHistoryEnabled: true,
    audioUploadEnabled: true,
    multiDoctorEnabled: false,
    clinicDashboardEnabled: false,
    teamManagementEnabled: false,
    organizationAuditEnabled: false
  },
  {
    code: "CLINIC",
    name: "Clínica",
    description:
      "Plano para clínicas com múltiplos médicos, gestão de equipe e auditoria por organização.",
    monthlyPriceCents: 29900,
    currency: "BRL",
    consultationLimit: null,
    fairUsePolicy: "Consultas ilimitadas com política de uso justo da organização.",
    txtExportEnabled: true,
    pdfExportEnabled: true,
    jsonExportEnabled: true,
    advancedTemplatesEnabled: true,
    fullHistoryEnabled: true,
    audioUploadEnabled: true,
    multiDoctorEnabled: true,
    clinicDashboardEnabled: true,
    teamManagementEnabled: true,
    organizationAuditEnabled: true
  }
];

export function getPlanDefinition(code: BillingPlanCode) {
  return PLAN_DEFINITIONS.find((plan) => plan.code === code) ?? PLAN_DEFINITIONS[0];
}

export function formatPlanPrice(plan: BillingPlanDefinition) {
  if (plan.monthlyPriceCents === 0) return "R$0";

  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: plan.currency
  }).format(plan.monthlyPriceCents / 100);
}

export function planAllowsFeature(plan: BillingPlanDefinition, feature: BillingFeature) {
  if (feature === "consultation") return true;
  if (feature === "txt_export") return plan.txtExportEnabled;
  if (feature === "pdf_export") return plan.pdfExportEnabled;
  if (feature === "json_export") return plan.jsonExportEnabled;
  if (feature === "advanced_templates") return plan.advancedTemplatesEnabled;
  if (feature === "full_history") return plan.fullHistoryEnabled;
  if (feature === "audio_upload") return plan.audioUploadEnabled;
  if (feature === "multi_doctor") return plan.multiDoctorEnabled;
  if (feature === "clinic_dashboard") return plan.clinicDashboardEnabled;
  if (feature === "team_management") return plan.teamManagementEnabled;
  if (feature === "organization_audit") return plan.organizationAuditEnabled;

  return false;
}

export function getUsageWarningThreshold(limit: number | null) {
  if (!limit) return null;
  return Math.max(1, Math.ceil(limit * 0.8));
}

export function evaluateConsultationUsage(plan: BillingPlanDefinition, monthlyConsultations: number) {
  const limit = plan.consultationLimit;
  const warningThreshold = getUsageWarningThreshold(limit);

  return {
    monthlyConsultations,
    consultationLimit: limit,
    remainingConsultations: limit === null ? null : Math.max(0, limit - monthlyConsultations),
    nearLimit: warningThreshold !== null && monthlyConsultations >= warningThreshold,
    canCreateConsultation: limit === null || monthlyConsultations < limit
  };
}

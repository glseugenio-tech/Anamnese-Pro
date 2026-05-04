import "server-only";

import type { Prisma } from "@/generated/prisma/client.ts";
import type { DoctorSession } from "@/lib/auth";
import { getMonthlyBillingPeriod } from "@/lib/billing/period";
import {
  getPlanDefinition,
  getUsageWarningThreshold,
  PLAN_DEFINITIONS,
  planAllowsFeature,
  type BillingFeature,
  type BillingPlanCode
} from "@/lib/billing/plans";
import { isPaidSubscriptionStatus } from "@/lib/billing/stripe-events";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/services/audit.service";

type UsageFeatureInput =
  | "consultation"
  | "transcription"
  | "clinical_note"
  | "export_txt"
  | "export_pdf"
  | "export_json"
  | "audio_upload"
  | "template_advanced";

type BillableUsageInput = {
  organizationId: string;
  doctorId?: string | null;
  consultationId?: string | null;
  feature: UsageFeatureInput;
  units: number;
  metadata?: Record<string, unknown>;
};

type PlanModel = Awaited<ReturnType<typeof syncDefaultPlans>>[number];

export class BillingAccessError extends Error {
  statusCode: number;
  payload: Record<string, unknown>;

  constructor(message: string, payload: Record<string, unknown> = {}, statusCode = 402) {
    super(message);
    this.name = "BillingAccessError";
    this.statusCode = statusCode;
    this.payload = payload;
  }
}

function getStripePriceIdForPlan(code: BillingPlanCode) {
  if (code === "PRO") return env.STRIPE_PRICE_PRO_MONTHLY ?? null;
  if (code === "CLINIC") return env.STRIPE_PRICE_CLINIC_MONTHLY ?? null;
  return null;
}

function featureToUsageFeature(feature: UsageFeatureInput) {
  if (feature === "consultation") return "CONSULTATION";
  if (feature === "transcription") return "TRANSCRIPTION";
  if (feature === "clinical_note") return "CLINICAL_NOTE";
  if (feature === "export_txt") return "EXPORT_TXT";
  if (feature === "export_pdf") return "EXPORT_PDF";
  if (feature === "export_json") return "EXPORT_JSON";
  if (feature === "audio_upload") return "AUDIO_UPLOAD";
  return "TEMPLATE_ADVANCED";
}

function toPlanDefinition(plan: PlanModel) {
  return {
    code: plan.code as BillingPlanCode,
    name: plan.name,
    description: plan.description,
    monthlyPriceCents: plan.monthlyPriceCents,
    currency: "BRL" as const,
    consultationLimit: plan.consultationLimit,
    fairUsePolicy: plan.fairUsePolicy,
    txtExportEnabled: plan.txtExportEnabled,
    pdfExportEnabled: plan.pdfExportEnabled,
    jsonExportEnabled: plan.jsonExportEnabled,
    advancedTemplatesEnabled: plan.advancedTemplatesEnabled,
    fullHistoryEnabled: plan.fullHistoryEnabled,
    audioUploadEnabled: plan.audioUploadEnabled,
    multiDoctorEnabled: plan.multiDoctorEnabled,
    clinicDashboardEnabled: plan.clinicDashboardEnabled,
    teamManagementEnabled: plan.teamManagementEnabled,
    organizationAuditEnabled: plan.organizationAuditEnabled
  };
}

export async function syncDefaultPlans() {
  return Promise.all(
    PLAN_DEFINITIONS.map((plan) =>
      prisma.plan.upsert({
        where: { code: plan.code },
        update: {
          name: plan.name,
          description: plan.description,
          monthlyPriceCents: plan.monthlyPriceCents,
          currency: plan.currency,
          consultationLimit: plan.consultationLimit,
          fairUsePolicy: plan.fairUsePolicy,
          txtExportEnabled: plan.txtExportEnabled,
          pdfExportEnabled: plan.pdfExportEnabled,
          jsonExportEnabled: plan.jsonExportEnabled,
          advancedTemplatesEnabled: plan.advancedTemplatesEnabled,
          fullHistoryEnabled: plan.fullHistoryEnabled,
          audioUploadEnabled: plan.audioUploadEnabled,
          multiDoctorEnabled: plan.multiDoctorEnabled,
          clinicDashboardEnabled: plan.clinicDashboardEnabled,
          teamManagementEnabled: plan.teamManagementEnabled,
          organizationAuditEnabled: plan.organizationAuditEnabled,
          stripePriceId: getStripePriceIdForPlan(plan.code)
        },
        create: {
          code: plan.code,
          name: plan.name,
          description: plan.description,
          monthlyPriceCents: plan.monthlyPriceCents,
          currency: plan.currency,
          consultationLimit: plan.consultationLimit,
          fairUsePolicy: plan.fairUsePolicy,
          txtExportEnabled: plan.txtExportEnabled,
          pdfExportEnabled: plan.pdfExportEnabled,
          jsonExportEnabled: plan.jsonExportEnabled,
          advancedTemplatesEnabled: plan.advancedTemplatesEnabled,
          fullHistoryEnabled: plan.fullHistoryEnabled,
          audioUploadEnabled: plan.audioUploadEnabled,
          multiDoctorEnabled: plan.multiDoctorEnabled,
          clinicDashboardEnabled: plan.clinicDashboardEnabled,
          teamManagementEnabled: plan.teamManagementEnabled,
          organizationAuditEnabled: plan.organizationAuditEnabled,
          stripePriceId: getStripePriceIdForPlan(plan.code)
        }
      })
    )
  );
}

export async function getPlanByCode(code: BillingPlanCode) {
  await syncDefaultPlans();

  return prisma.plan.findUniqueOrThrow({
    where: { code }
  });
}

export async function getPlanByStripePriceId(priceId: string | null | undefined) {
  await syncDefaultPlans();

  if (!priceId) {
    return prisma.plan.findUniqueOrThrow({ where: { code: "FREE" } });
  }

  return (
    (await prisma.plan.findFirst({
      where: { stripePriceId: priceId }
    })) ?? prisma.plan.findUniqueOrThrow({ where: { code: "FREE" } })
  );
}

export async function getOrganizationBillingStatus(organizationId: string) {
  await syncDefaultPlans();

  const [freePlan, subscription, monthlyConsultations] = await Promise.all([
    prisma.plan.findUniqueOrThrow({ where: { code: "FREE" } }),
    prisma.subscription.findFirst({
      where: {
        organizationId,
        status: { in: ["ACTIVE", "TRIALING", "PAST_DUE"] }
      },
      orderBy: { updatedAt: "desc" },
      include: { plan: true }
    }),
    prisma.consultation.count({
      where: {
        organizationId,
        deletedAt: null,
        createdAt: {
          gte: getMonthlyBillingPeriod().periodStart,
          lt: getMonthlyBillingPeriod().periodEnd
        }
      }
    })
  ]);

  const activeSubscription =
    subscription && isPaidSubscriptionStatus(subscription.status) ? subscription : null;
  const plan = activeSubscription?.plan ?? freePlan;
  const definition = toPlanDefinition(plan);
  const limit = definition.consultationLimit;
  const warningThreshold = getUsageWarningThreshold(limit);
  const remainingConsultations = limit === null ? null : Math.max(0, limit - monthlyConsultations);
  const canCreateConsultation = limit === null || monthlyConsultations < limit;

  return {
    plan: definition,
    subscription: activeSubscription
      ? {
          id: activeSubscription.id,
          status: activeSubscription.status,
          stripeCustomerId: activeSubscription.stripeCustomerId,
          stripeSubscriptionId: activeSubscription.stripeSubscriptionId,
          currentPeriodStart: activeSubscription.currentPeriodStart?.toISOString() ?? null,
          currentPeriodEnd: activeSubscription.currentPeriodEnd?.toISOString() ?? null,
          cancelAtPeriodEnd: activeSubscription.cancelAtPeriodEnd
        }
      : null,
    usage: {
      monthlyConsultations,
      consultationLimit: limit,
      remainingConsultations,
      nearLimit: warningThreshold !== null && monthlyConsultations >= warningThreshold,
      canCreateConsultation
    },
    entitlements: {
      txtExport: definition.txtExportEnabled,
      pdfExport: definition.pdfExportEnabled,
      jsonExport: definition.jsonExportEnabled,
      advancedTemplates: definition.advancedTemplatesEnabled,
      fullHistory: definition.fullHistoryEnabled,
      audioUpload: definition.audioUploadEnabled,
      multiDoctor: definition.multiDoctorEnabled,
      clinicDashboard: definition.clinicDashboardEnabled,
      teamManagement: definition.teamManagementEnabled,
      organizationAudit: definition.organizationAuditEnabled
    }
  };
}

export async function assertCanCreateConsultation(session: DoctorSession, request?: Request) {
  const billing = await getOrganizationBillingStatus(session.user.organizationId);

  if (billing.usage.canCreateConsultation) {
    return billing;
  }

  await writeAuditLog({
    action: "BILLING_USAGE_LIMIT_BLOCKED",
    organizationId: session.user.organizationId,
    doctorId: session.user.id,
    request,
    entityType: "Billing",
    entityId: session.user.organizationId,
    metadata: {
      plan: billing.plan.code,
      monthlyConsultations: billing.usage.monthlyConsultations,
      consultationLimit: billing.usage.consultationLimit
    }
  });

  throw new BillingAccessError("Limite mensal do plano Free atingido.", {
    billing
  });
}

export async function assertFeatureAccess(
  organizationId: string,
  feature: BillingFeature,
  message = "Recurso indisponível no plano atual."
) {
  const billing = await getOrganizationBillingStatus(organizationId);

  if (planAllowsFeature(billing.plan, feature)) {
    return billing;
  }

  throw new BillingAccessError(message, { billing });
}

export async function recordBillableUsage(input: BillableUsageInput) {
  const { periodStart, periodEnd } = getMonthlyBillingPeriod();

  await prisma.usageRecord.create({
    data: {
      organizationId: input.organizationId,
      doctorId: input.doctorId ?? null,
      consultationId: input.consultationId ?? null,
      feature: featureToUsageFeature(input.feature),
      units: input.units,
      periodStart,
      periodEnd,
      metadata: (input.metadata ?? {}) as Prisma.InputJsonValue
    }
  });

  await writeAuditLog({
    action: "BILLING_USAGE_RECORDED",
    organizationId: input.organizationId,
    doctorId: input.doctorId ?? null,
    consultationId: input.consultationId ?? null,
    entityType: "UsageRecord",
    entityId: input.consultationId ?? input.organizationId,
    metadata: {
      feature: input.feature,
      units: input.units
    }
  });

  return { recorded: true };
}

export async function ensureOrganizationMember(userId: string, organizationId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, email: true }
  });

  if (!user) return null;

  return prisma.organizationMember.upsert({
    where: {
      organizationId_userId: {
        organizationId,
        userId
      }
    },
    update: {
      role: user.role,
      status: "ACTIVE"
    },
    create: {
      organizationId,
      userId,
      invitedEmail: user.email,
      role: user.role,
      status: "ACTIVE"
    }
  });
}

export function getStaticPlanDefinition(code: BillingPlanCode) {
  return getPlanDefinition(code);
}

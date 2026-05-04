import type { BillingPlanCode } from "@/lib/billing/plans";

export type StripeSubscriptionStatus =
  | "incomplete"
  | "incomplete_expired"
  | "trialing"
  | "active"
  | "past_due"
  | "canceled"
  | "unpaid"
  | "paused";

export function normalizeStripeSubscriptionStatus(status: string) {
  const normalized = status.toLowerCase();

  if (normalized === "incomplete") return "INCOMPLETE";
  if (normalized === "incomplete_expired") return "INCOMPLETE_EXPIRED";
  if (normalized === "trialing") return "TRIALING";
  if (normalized === "active") return "ACTIVE";
  if (normalized === "past_due") return "PAST_DUE";
  if (normalized === "canceled") return "CANCELED";
  if (normalized === "unpaid") return "UNPAID";
  if (normalized === "paused") return "PAUSED";

  return "INCOMPLETE";
}

export function isPaidSubscriptionStatus(status: string | null | undefined) {
  return status === "ACTIVE" || status === "TRIALING" || status === "PAST_DUE";
}

export function resolvePlanCodeFromPriceId(
  priceId: string | null | undefined,
  priceIds: { pro?: string; clinic?: string }
): BillingPlanCode {
  if (priceId && priceIds.clinic && priceId === priceIds.clinic) return "CLINIC";
  if (priceId && priceIds.pro && priceId === priceIds.pro) return "PRO";

  return "FREE";
}

export function unixSecondsToDate(value: number | null | undefined) {
  return typeof value === "number" ? new Date(value * 1000) : null;
}

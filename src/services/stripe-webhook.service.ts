import "server-only";

import type { AuditAction } from "@/generated/prisma/enums.ts";
import {
  normalizeStripeSubscriptionStatus,
  unixSecondsToDate
} from "@/lib/billing/stripe-events";
import { prisma } from "@/lib/prisma";
import { getPlanByStripePriceId } from "@/services/billing.service";
import { writeAuditLog } from "@/services/audit.service";
import {
  getStripeCustomerId,
  getStripeSubscriptionPriceId,
  retrieveStripeSubscription,
  type StripeCheckoutSession,
  type StripeInvoice,
  type StripeSubscription
} from "@/services/stripe.service";

async function findOrganizationId(input: {
  metadata?: Record<string, string>;
  customerId?: string | null;
  subscriptionId?: string | null;
}) {
  if (input.metadata?.organizationId) {
    return input.metadata.organizationId;
  }

  if (input.subscriptionId) {
    const subscription = await prisma.subscription.findUnique({
      where: { stripeSubscriptionId: input.subscriptionId },
      select: { organizationId: true }
    });

    if (subscription) {
      return subscription.organizationId;
    }
  }

  if (input.customerId) {
    const organization = await prisma.organization.findUnique({
      where: { stripeCustomerId: input.customerId },
      select: { id: true }
    });

    return organization?.id ?? null;
  }

  return null;
}

export async function upsertSubscriptionFromStripe(subscription: StripeSubscription) {
  const customerId = getStripeCustomerId(subscription.customer);
  const priceId = getStripeSubscriptionPriceId(subscription);
  const plan = await getPlanByStripePriceId(priceId);
  const organizationId = await findOrganizationId({
    metadata: subscription.metadata,
    customerId,
    subscriptionId: subscription.id
  });

  if (!organizationId) {
    return null;
  }

  if (customerId) {
    await prisma.organization.update({
      where: { id: organizationId },
      data: { stripeCustomerId: customerId }
    });
  }

  return prisma.subscription.upsert({
    where: { stripeSubscriptionId: subscription.id },
    update: {
      planId: plan.id,
      stripeCustomerId: customerId,
      stripePriceId: priceId,
      status: normalizeStripeSubscriptionStatus(subscription.status),
      currentPeriodStart: unixSecondsToDate(subscription.current_period_start),
      currentPeriodEnd: unixSecondsToDate(subscription.current_period_end),
      cancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end),
      canceledAt: unixSecondsToDate(subscription.canceled_at)
    },
    create: {
      organizationId,
      planId: plan.id,
      stripeCustomerId: customerId,
      stripeSubscriptionId: subscription.id,
      stripePriceId: priceId,
      status: normalizeStripeSubscriptionStatus(subscription.status),
      currentPeriodStart: unixSecondsToDate(subscription.current_period_start),
      currentPeriodEnd: unixSecondsToDate(subscription.current_period_end),
      cancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end),
      canceledAt: unixSecondsToDate(subscription.canceled_at)
    }
  });
}

async function writeBillingAudit(input: {
  action: AuditAction;
  organizationId: string | null;
  entityId?: string | null;
  metadata: Record<string, unknown>;
}) {
  await writeAuditLog({
    action: input.action,
    organizationId: input.organizationId,
    entityType: "Billing",
    entityId: input.entityId ?? input.organizationId ?? null,
    metadata: input.metadata
  });
}

export async function handleCheckoutCompleted(session: StripeCheckoutSession) {
  const organizationId = await findOrganizationId({
    metadata: session.metadata,
    customerId: session.customer ?? null,
    subscriptionId: session.subscription ?? null
  });

  if (organizationId && session.customer) {
    await prisma.organization.update({
      where: { id: organizationId },
      data: { stripeCustomerId: session.customer }
    });
  }

  if (session.subscription) {
    const subscription = await retrieveStripeSubscription(session.subscription);
    await upsertSubscriptionFromStripe(subscription);
  }

  await writeBillingAudit({
    action: "BILLING_CHECKOUT_COMPLETED",
    organizationId,
    entityId: session.id,
    metadata: {
      stripeEvent: "checkout.session.completed",
      checkoutSessionId: session.id,
      stripeCustomerId: session.customer ?? null,
      stripeSubscriptionId: session.subscription ?? null,
      planCode: session.metadata?.planCode ?? null
    }
  });
}

export async function handleSubscriptionEvent(
  action: AuditAction,
  subscription: StripeSubscription,
  stripeEvent: string
) {
  const saved = await upsertSubscriptionFromStripe(subscription);

  await writeBillingAudit({
    action,
    organizationId: saved?.organizationId ?? null,
    entityId: subscription.id,
    metadata: {
      stripeEvent,
      stripeSubscriptionId: subscription.id,
      stripeCustomerId: getStripeCustomerId(subscription.customer),
      stripeStatus: subscription.status,
      stripePriceId: getStripeSubscriptionPriceId(subscription)
    }
  });
}

export async function handleInvoiceEvent(
  action: AuditAction,
  invoice: StripeInvoice,
  stripeEvent: string
) {
  const subscription =
    invoice.subscription ? await retrieveStripeSubscription(invoice.subscription) : null;
  const saved = subscription ? await upsertSubscriptionFromStripe(subscription) : null;
  const organizationId =
    saved?.organizationId ??
    (await findOrganizationId({
      metadata: invoice.metadata,
      customerId: invoice.customer ?? null,
      subscriptionId: invoice.subscription ?? null
    }));

  await writeBillingAudit({
    action,
    organizationId,
    entityId: invoice.id,
    metadata: {
      stripeEvent,
      invoiceId: invoice.id,
      stripeCustomerId: invoice.customer ?? null,
      stripeSubscriptionId: invoice.subscription ?? null
    }
  });
}

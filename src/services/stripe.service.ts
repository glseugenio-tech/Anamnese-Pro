import "server-only";

import crypto from "node:crypto";
import { getStripeSecretKey, getStripeWebhookSecret } from "@/lib/env";

const STRIPE_API_BASE = "https://api.stripe.com";
const STRIPE_API_VERSION = "2026-02-25.clover";

export type StripeCheckoutSession = {
  id: string;
  object: "checkout.session";
  customer?: string | null;
  subscription?: string | null;
  metadata?: Record<string, string>;
  url?: string | null;
};

export type StripeSubscription = {
  id: string;
  object: "subscription";
  customer: string | { id: string };
  status: string;
  current_period_start?: number | null;
  current_period_end?: number | null;
  cancel_at_period_end?: boolean;
  canceled_at?: number | null;
  metadata?: Record<string, string>;
  items?: {
    data?: Array<{
      price?: {
        id?: string;
      };
    }>;
  };
};

export type StripeInvoice = {
  id: string;
  object: "invoice";
  customer?: string | null;
  subscription?: string | null;
  metadata?: Record<string, string>;
};

export type StripeEvent = {
  id: string;
  type: string;
  data: {
    object: StripeCheckoutSession | StripeSubscription | StripeInvoice;
  };
};

type StripeRequestOptions = {
  method?: "GET" | "POST";
  body?: URLSearchParams;
};

function toStripeForm(fields: Record<string, string | number | boolean | null | undefined>) {
  const params = new URLSearchParams();

  Object.entries(fields).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      params.append(key, String(value));
    }
  });

  return params;
}

async function stripeRequest<T>(path: string, options: StripeRequestOptions = {}) {
  const method = options.method ?? "POST";
  const response = await fetch(`${STRIPE_API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${getStripeSecretKey()}`,
      "Stripe-Version": STRIPE_API_VERSION,
      ...(method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {})
    },
    body: method === "POST" ? options.body : undefined
  });

  const data = (await response.json()) as T & { error?: { message?: string } };

  if (!response.ok) {
    throw new Error(data.error?.message || "Falha na comunicação com Stripe.");
  }

  return data as T;
}

export async function createStripeCustomer(input: {
  email: string;
  name: string;
  organizationId: string;
}) {
  const body = toStripeForm({
    email: input.email,
    name: input.name,
    "metadata[organizationId]": input.organizationId
  });

  return stripeRequest<{ id: string }>("/v1/customers", { body });
}

export async function createStripeCheckoutSession(input: {
  customerId: string;
  priceId: string;
  planCode: string;
  organizationId: string;
  successUrl: string;
  cancelUrl: string;
}) {
  const body = toStripeForm({
    mode: "subscription",
    customer: input.customerId,
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    client_reference_id: input.organizationId,
    "line_items[0][price]": input.priceId,
    "line_items[0][quantity]": 1,
    "metadata[organizationId]": input.organizationId,
    "metadata[planCode]": input.planCode,
    "subscription_data[metadata][organizationId]": input.organizationId,
    "subscription_data[metadata][planCode]": input.planCode,
    allow_promotion_codes: true
  });

  return stripeRequest<StripeCheckoutSession>("/v1/checkout/sessions", { body });
}

export async function createStripeBillingPortalSession(input: {
  customerId: string;
  returnUrl: string;
}) {
  const body = toStripeForm({
    customer: input.customerId,
    return_url: input.returnUrl
  });

  return stripeRequest<{ id: string; url: string }>("/v1/billing_portal/sessions", {
    body
  });
}

export async function retrieveStripeSubscription(subscriptionId: string) {
  return stripeRequest<StripeSubscription>(
    `/v1/subscriptions/${encodeURIComponent(subscriptionId)}`,
    { method: "GET" }
  );
}

export function getStripeCustomerId(value: StripeSubscription["customer"] | string | null | undefined) {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}

export function getStripeSubscriptionPriceId(subscription: StripeSubscription) {
  return subscription.items?.data?.[0]?.price?.id ?? null;
}

export function verifyStripeWebhookSignature(rawBody: string, signatureHeader: string | null) {
  if (!signatureHeader) {
    throw new Error("Assinatura Stripe ausente.");
  }

  const timestamp = signatureHeader
    .split(",")
    .find((part) => part.startsWith("t="))
    ?.slice(2);
  const signatures = signatureHeader
    .split(",")
    .filter((part) => part.startsWith("v1="))
    .map((part) => part.slice(3));

  if (!timestamp || signatures.length === 0) {
    throw new Error("Assinatura Stripe inválida.");
  }

  const timestampNumber = Number(timestamp);
  const ageSeconds = Math.abs(Date.now() / 1000 - timestampNumber);

  if (!Number.isFinite(timestampNumber) || ageSeconds > 300) {
    throw new Error("Assinatura Stripe expirada.");
  }

  const expected = crypto
    .createHmac("sha256", getStripeWebhookSecret())
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest("hex");
  const expectedBuffer = Buffer.from(expected, "hex");
  const isValid = signatures.some((signature) => {
    const signatureBuffer = Buffer.from(signature, "hex");

    return (
      signatureBuffer.length === expectedBuffer.length &&
      crypto.timingSafeEqual(signatureBuffer, expectedBuffer)
    );
  });

  if (!isValid) {
    throw new Error("Assinatura Stripe não confere.");
  }
}

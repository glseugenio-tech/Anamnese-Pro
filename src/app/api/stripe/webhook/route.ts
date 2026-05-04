import { NextResponse } from "next/server";
import {
  handleCheckoutCompleted,
  handleInvoiceEvent,
  handleSubscriptionEvent
} from "@/services/stripe-webhook.service";
import {
  verifyStripeWebhookSignature,
  type StripeCheckoutSession,
  type StripeEvent,
  type StripeInvoice,
  type StripeSubscription
} from "@/services/stripe.service";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const rawBody = await request.text();

  try {
    verifyStripeWebhookSignature(rawBody, request.headers.get("stripe-signature"));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Webhook Stripe inválido.";
    return NextResponse.json({ message }, { status: 400 });
  }

  const event = JSON.parse(rawBody) as StripeEvent;

  try {
    if (event.type === "checkout.session.completed") {
      await handleCheckoutCompleted(event.data.object as StripeCheckoutSession);
    }

    if (event.type === "customer.subscription.created") {
      await handleSubscriptionEvent(
        "BILLING_SUBSCRIPTION_CREATED",
        event.data.object as StripeSubscription,
        event.type
      );
    }

    if (event.type === "customer.subscription.updated") {
      await handleSubscriptionEvent(
        "BILLING_SUBSCRIPTION_UPDATED",
        event.data.object as StripeSubscription,
        event.type
      );
    }

    if (event.type === "customer.subscription.deleted") {
      await handleSubscriptionEvent(
        "BILLING_SUBSCRIPTION_DELETED",
        event.data.object as StripeSubscription,
        event.type
      );
    }

    if (event.type === "invoice.payment_failed") {
      await handleInvoiceEvent(
        "BILLING_PAYMENT_FAILED",
        event.data.object as StripeInvoice,
        event.type
      );
    }

    if (event.type === "invoice.paid") {
      await handleInvoiceEvent(
        "BILLING_PAYMENT_PAID",
        event.data.object as StripeInvoice,
        event.type
      );
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao processar webhook Stripe.";
    return NextResponse.json({ message }, { status: 500 });
  }
}

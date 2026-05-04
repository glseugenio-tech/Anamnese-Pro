import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentDoctorSession } from "@/lib/auth";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { getPlanByCode } from "@/services/billing.service";
import { writeAuditLog } from "@/services/audit.service";
import { createStripeCheckoutSession, createStripeCustomer } from "@/services/stripe.service";

export const runtime = "nodejs";

const checkoutSchema = z.object({
  planCode: z.enum(["PRO", "CLINIC"])
});

function getBaseUrl(request: Request) {
  const requestUrl = new URL(request.url);
  return env.APP_URL || `${requestUrl.protocol}//${requestUrl.host}`;
}

export async function POST(request: Request) {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  if (session.user.role !== "CLINIC_ADMIN") {
    return NextResponse.json(
      { message: "Cobrança restrita ao administrador da organizacao." },
      { status: 403 }
    );
  }

  try {
    const payload = checkoutSchema.parse(await request.json());
    const plan = await getPlanByCode(payload.planCode);

    if (!plan.stripePriceId) {
      return NextResponse.json(
        { message: "Preço Stripe não configurado para este plano." },
        { status: 500 }
      );
    }

    const organization = await prisma.organization.findUniqueOrThrow({
      where: { id: session.user.organizationId },
      select: {
        id: true,
        name: true,
        stripeCustomerId: true
      }
    });
    let stripeCustomerId = organization.stripeCustomerId;

    if (!stripeCustomerId) {
      const customer = await createStripeCustomer({
        email: session.user.email,
        name: organization.name || session.user.name,
        organizationId: organization.id
      });
      stripeCustomerId = customer.id;

      await prisma.organization.update({
        where: { id: organization.id },
        data: { stripeCustomerId }
      });
    }

    const baseUrl = getBaseUrl(request);
    const checkout = await createStripeCheckoutSession({
      customerId: stripeCustomerId,
      priceId: plan.stripePriceId,
      planCode: payload.planCode,
      organizationId: organization.id,
      successUrl: `${baseUrl}/billing?checkout=success`,
      cancelUrl: `${baseUrl}/pricing?checkout=cancelled`
    });

    await writeAuditLog({
      action: "BILLING_CHECKOUT_STARTED",
      organizationId: session.user.organizationId,
      doctorId: session.user.id,
      request,
      entityType: "Billing",
      entityId: organization.id,
      metadata: {
        planCode: payload.planCode,
        stripeCustomerId,
        checkoutSessionId: checkout.id
      }
    });

    return NextResponse.json({ url: checkout.url });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha ao iniciar checkout.";
    return NextResponse.json({ message }, { status: 400 });
  }
}

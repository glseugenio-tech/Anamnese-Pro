import { NextResponse } from "next/server";
import { getCurrentDoctorSession } from "@/lib/auth";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/services/audit.service";
import { createStripeBillingPortalSession } from "@/services/stripe.service";

export const runtime = "nodejs";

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
      { message: "Cobranca restrita ao administrador da organizacao." },
      { status: 403 }
    );
  }

  try {
    const organization = await prisma.organization.findUniqueOrThrow({
      where: { id: session.user.organizationId },
      select: {
        id: true,
        stripeCustomerId: true
      }
    });

    if (!organization.stripeCustomerId) {
      return NextResponse.json(
        { message: "Nenhum cliente Stripe encontrado para esta organização." },
        { status: 404 }
      );
    }

    const portal = await createStripeBillingPortalSession({
      customerId: organization.stripeCustomerId,
      returnUrl: `${getBaseUrl(request)}/billing`
    });

    await writeAuditLog({
      action: "BILLING_PORTAL_OPENED",
      organizationId: session.user.organizationId,
      doctorId: session.user.id,
      request,
      entityType: "Billing",
      entityId: organization.id,
      metadata: {
        stripeCustomerId: organization.stripeCustomerId
      }
    });

    return NextResponse.json({ url: portal.url });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao abrir gerenciamento de assinatura.";
    return NextResponse.json({ message }, { status: 400 });
  }
}

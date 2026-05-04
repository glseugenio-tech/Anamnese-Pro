import { NextResponse } from "next/server";
import { z } from "zod";
import { friendlyErrors, toPublicApiError } from "@/lib/api-errors";
import { getCurrentDoctorSession } from "@/lib/auth";
import { requirePilotOnboardingForApi } from "@/lib/pilot";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  generateAndSaveStructuredData,
  structuredDataResponse
} from "@/services/structured-clinical-export.service";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const payloadSchema = z.object({
  regenerate: z.boolean().optional()
});

function errorResponse(error: unknown) {
  const publicError = toPublicApiError(error, {
    fallbackMessage: friendlyErrors.aiNote,
    defaultStatus: 400,
    invalidPayloadMessage: "Dados invalidos para gerar exportacao estruturada.",
    knownMessages: [
      { includes: "Consulta nao encontrada", status: 404, message: "Consulta nao encontrada." },
      {
        includes: "Consentimento aceito",
        status: 409,
        message: "Consentimento aceito obrigatorio antes da exportacao estruturada."
      }
    ]
  });

  return NextResponse.json({ message: publicError.message }, { status: publicError.status });
}

export async function POST(request: Request, context: RouteContext) {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  const onboardingResponse = await requirePilotOnboardingForApi(session);
  if (onboardingResponse) return onboardingResponse;

  const limited = enforceRateLimit(request, {
    namespace: "structured-data-generate",
    keyParts: [session.user.organizationId, session.user.id],
    limit: 20,
    windowMs: 60_000
  });

  if (limited) return limited;

  try {
    const { id } = await context.params;
    const payload = payloadSchema.parse(await request.json().catch(() => ({})));
    const result = await generateAndSaveStructuredData({
      session,
      consultationId: id,
      request,
      regenerate: payload.regenerate
    });

    return NextResponse.json({
      structuredData: structuredDataResponse(result.record, result.data)
    });
  } catch (error) {
    return errorResponse(error);
  }
}

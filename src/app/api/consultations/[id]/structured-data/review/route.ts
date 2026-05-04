import { NextResponse } from "next/server";
import { z } from "zod";
import { friendlyErrors, toPublicApiError } from "@/lib/api-errors";
import { getCurrentDoctorSession } from "@/lib/auth";
import { requirePilotOnboardingForApi } from "@/lib/pilot";
import {
  reviewStructuredData,
  structuredDataResponse
} from "@/services/structured-clinical-export.service";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const payloadSchema = z.object({
  confirmed: z.literal(true),
  physicianClinicalResponsibilityAccepted: z.boolean().optional(),
  clinicalResponsibilityAttestationVersion: z.string().min(1).max(80).optional(),
  structuredDataId: z.string().min(1).optional()
});

function errorResponse(error: unknown) {
  const publicError = toPublicApiError(error, {
    fallbackMessage: friendlyErrors.update,
    defaultStatus: 400,
    invalidPayloadMessage: "Confirmacao de revisao obrigatoria.",
    knownMessages: [
      {
        includes: "Dados estruturados nao encontrados",
        status: 404,
        message: "Dados estruturados nao encontrados."
      },
      {
        includes: "Confirmacao de revisao",
        status: 409,
        message: "Confirme a revisao profissional antes de marcar como revisado."
      },
      {
        includes: "Conteudo clinico decisorio",
        status: 409,
        message: "Este conteudo deve ser editado ou regenerado antes da revisao documental."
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

  try {
    const { id } = await context.params;
    const payload = payloadSchema.parse(await request.json());
    const result = await reviewStructuredData({
      session,
      consultationId: id,
      structuredDataId: payload.structuredDataId,
      confirmed: payload.confirmed,
      physicianClinicalResponsibilityAccepted: payload.physicianClinicalResponsibilityAccepted,
      clinicalResponsibilityAttestationVersion: payload.clinicalResponsibilityAttestationVersion,
      request
    });

    return NextResponse.json({
      structuredData: structuredDataResponse(result.record, result.data)
    });
  } catch (error) {
    return errorResponse(error);
  }
}

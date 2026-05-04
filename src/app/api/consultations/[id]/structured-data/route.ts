import { NextResponse } from "next/server";
import { friendlyErrors, toPublicApiError } from "@/lib/api-errors";
import { getCurrentDoctorSession } from "@/lib/auth";
import { clinicalStructuredPatchSchema } from "@/lib/clinical-structured/schemas/clinical-structured.schema";
import { toStructuredDataDisplayResponse } from "@/lib/clinical-structured/display-response";
import { requirePilotOnboardingForApi } from "@/lib/pilot";
import {
  getStructuredDataForConsultation,
  updateStructuredData
} from "@/services/structured-clinical-export.service";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function errorResponse(error: unknown) {
  const publicError = toPublicApiError(error, {
    fallbackMessage: friendlyErrors.update,
    defaultStatus: 400,
    invalidPayloadMessage: "JSON clinico estruturado invalido.",
    knownMessages: [
      {
        includes: "Dados estruturados nao encontrados",
        status: 404,
        message: "Dados estruturados nao encontrados."
      }
    ]
  });

  return NextResponse.json({ message: publicError.message }, { status: publicError.status });
}

export async function GET(_request: Request, context: RouteContext) {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  const onboardingResponse = await requirePilotOnboardingForApi(session);
  if (onboardingResponse) return onboardingResponse;

  const { id } = await context.params;
  const existing = await getStructuredDataForConsultation(session, id);

  if (!existing) {
    return NextResponse.json({ message: "Dados estruturados ainda nao gerados." }, { status: 404 });
  }

  return NextResponse.json({
    structuredData: toStructuredDataDisplayResponse(existing.record, existing.data)
  });
}

export async function PATCH(request: Request, context: RouteContext) {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  const onboardingResponse = await requirePilotOnboardingForApi(session);
  if (onboardingResponse) return onboardingResponse;

  try {
    const { id } = await context.params;
    const payload = clinicalStructuredPatchSchema.parse(await request.json());
    const result = await updateStructuredData({
      session,
      consultationId: id,
      data: payload.data,
      changeReason: payload.changeReason,
      request
    });

    return NextResponse.json({
      structuredData: toStructuredDataDisplayResponse(result.record, result.data)
    });
  } catch (error) {
    return errorResponse(error);
  }
}

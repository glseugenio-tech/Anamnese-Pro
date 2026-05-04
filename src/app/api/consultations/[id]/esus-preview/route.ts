import { NextResponse } from "next/server";
import { getCurrentDoctorSession } from "@/lib/auth";
import { requirePilotOnboardingForApi } from "@/lib/pilot";
import {
  consultationExistsForExportAttempt,
  getStructuredDataForConsultation,
  prepareStructuredDataForExport,
  registerStructuredClinicalExport,
  structuredExporters
} from "@/services/structured-clinical-export.service";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  const onboardingResponse = await requirePilotOnboardingForApi(session);
  if (onboardingResponse) return onboardingResponse;

  const { id } = await context.params;
  const existing = await getStructuredDataForConsultation(session, id);

  if (!existing) {
    if (await consultationExistsForExportAttempt(session, id)) {
      await registerStructuredClinicalExport({
        session,
        request,
        consultationId: id,
        structuredDataId: null,
        exportType: "ESUS_PREVIEW",
        status: "NOT_FOUND_STRUCTURED_DATA",
        isDraft: true,
        reviewStatus: "NOT_FOUND_STRUCTURED_DATA",
        errorCode: "STRUCTURED_DATA_NOT_FOUND",
        blockedReason: "Dados estruturados ainda nao gerados."
      });
    }

    return NextResponse.json({ message: "Dados estruturados ainda nao gerados." }, { status: 404 });
  }

  try {
    const exportData = prepareStructuredDataForExport(existing.data, {
      physicianClinicalResponsibilityAccepted: existing.record.physicianClinicalResponsibilityAccepted
    });
    const isDraft = !exportData.review.reviewed_by_physician;
    const preview = structuredExporters.esusPreview(exportData);

    await registerStructuredClinicalExport({
      session,
      request,
      consultationId: id,
      structuredDataId: existing.record.id,
      exportType: "ESUS_PREVIEW",
      status: isDraft ? "EXPORTED_DRAFT" : "EXPORTED_FINAL",
      isDraft,
      reviewStatus: existing.record.reviewStatus,
      schemaVersion: existing.record.schemaVersion,
      physicianClinicalResponsibilityAccepted: existing.record.physicianClinicalResponsibilityAccepted
    });

    return NextResponse.json(preview);
  } catch {
    await registerStructuredClinicalExport({
      session,
      request,
      consultationId: id,
      structuredDataId: existing.record.id,
      exportType: "ESUS_PREVIEW",
      status: "FAILED",
      isDraft: !existing.data.review.reviewed_by_physician,
      reviewStatus: existing.record.reviewStatus,
      schemaVersion: existing.record.schemaVersion,
      errorCode: "ESUS_PREVIEW_FAILED",
      blockedReason: "Falha ao preparar preview e-SUS.",
      physicianClinicalResponsibilityAccepted: existing.record.physicianClinicalResponsibilityAccepted
    });

    return NextResponse.json({ message: "Nao foi possivel preparar o preview e-SUS." }, { status: 400 });
  }
}

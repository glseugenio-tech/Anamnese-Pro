import { NextResponse } from "next/server";
import { friendlyErrors, toPublicApiError } from "@/lib/api-errors";
import { getCurrentDoctorSession } from "@/lib/auth";
import { requirePilotOnboardingForApi } from "@/lib/pilot";
import {
  assertStructuredPdfExportAllowed,
  buildStructuredExportFileName,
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

function errorResponse(error: unknown) {
  const publicError = toPublicApiError(error, {
    fallbackMessage: friendlyErrors.export,
    defaultStatus: 400,
    knownMessages: [
      {
        includes: "PDF final exige revisao",
        status: 409,
        message:
          "PDF final exige revisao profissional. Use draft=true para gerar rascunho com marca de revisao obrigatoria."
      }
    ]
  });

  return NextResponse.json({ message: publicError.message }, { status: publicError.status });
}

export async function GET(request: Request, context: RouteContext) {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  const onboardingResponse = await requirePilotOnboardingForApi(session);
  if (onboardingResponse) return onboardingResponse;

  let failureContext:
    | {
        consultationId: string;
        structuredDataId: string;
        reviewStatus: string;
        schemaVersion: string;
        isDraft: boolean;
        physicianClinicalResponsibilityAccepted: boolean;
      }
    | null = null;
  let blockedRequiresReviewRegistered = false;

  try {
    const { id } = await context.params;
    const existing = await getStructuredDataForConsultation(session, id);

    if (!existing) {
      if (await consultationExistsForExportAttempt(session, id)) {
        await registerStructuredClinicalExport({
          session,
          request,
          consultationId: id,
          structuredDataId: null,
          exportType: "PDF",
          status: "NOT_FOUND_STRUCTURED_DATA",
          isDraft: true,
          reviewStatus: "NOT_FOUND_STRUCTURED_DATA",
          errorCode: "STRUCTURED_DATA_NOT_FOUND",
          blockedReason: "Dados estruturados ainda nao gerados."
        });
      }

      return NextResponse.json({ message: "Dados estruturados ainda nao gerados." }, { status: 404 });
    }

    const draft = new URL(request.url).searchParams.get("draft") === "true";
    failureContext = {
      consultationId: id,
      structuredDataId: existing.record.id,
      reviewStatus: existing.record.reviewStatus,
      schemaVersion: existing.record.schemaVersion,
      isDraft: !existing.data.review.reviewed_by_physician,
      physicianClinicalResponsibilityAccepted: existing.record.physicianClinicalResponsibilityAccepted
    };

    if (!existing.data.review.reviewed_by_physician && !draft) {
      await registerStructuredClinicalExport({
        session,
        request,
        consultationId: id,
        structuredDataId: existing.record.id,
        exportType: "PDF",
        status: "BLOCKED_REQUIRES_REVIEW",
        isDraft: false,
        reviewStatus: existing.record.reviewStatus,
        schemaVersion: existing.record.schemaVersion,
        blockedReason: "PDF final exige revisão profissional.",
        errorCode: "PDF_FINAL_REQUIRES_REVIEW",
        physicianClinicalResponsibilityAccepted: existing.record.physicianClinicalResponsibilityAccepted
      });
      blockedRequiresReviewRegistered = true;
    }

    assertStructuredPdfExportAllowed(existing.data, draft);
    const exportData = prepareStructuredDataForExport(existing.data, {
      physicianClinicalResponsibilityAccepted: existing.record.physicianClinicalResponsibilityAccepted
    });
    const isDraft = !exportData.review.reviewed_by_physician;

    const pdf = await structuredExporters.pdf(exportData);

    await registerStructuredClinicalExport({
      session,
      request,
      consultationId: id,
      structuredDataId: existing.record.id,
      exportType: "PDF",
      status: isDraft ? "EXPORTED_DRAFT" : "EXPORTED_FINAL",
      isDraft,
      reviewStatus: existing.record.reviewStatus,
      schemaVersion: existing.record.schemaVersion,
      physicianClinicalResponsibilityAccepted: existing.record.physicianClinicalResponsibilityAccepted
    });

    return new Response(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${buildStructuredExportFileName(exportData, "pdf")}"`
      }
    });
  } catch (error) {
    if (failureContext && !blockedRequiresReviewRegistered) {
      await registerStructuredClinicalExport({
        session,
        request,
        consultationId: failureContext.consultationId,
        structuredDataId: failureContext.structuredDataId,
        exportType: "PDF",
        status: "FAILED",
        isDraft: failureContext.isDraft,
        reviewStatus: failureContext.reviewStatus,
        schemaVersion: failureContext.schemaVersion,
        blockedReason: "Falha ao preparar exportacao PDF.",
        errorCode: "EXPORT_PDF_FAILED",
        physicianClinicalResponsibilityAccepted: failureContext.physicianClinicalResponsibilityAccepted
      });
    }

    return errorResponse(error);
  }
}

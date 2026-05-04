import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentDoctorSession } from "@/lib/auth";
import { requirePilotOnboardingForApi } from "@/lib/pilot";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  consultationExistsForExportAttempt,
  registerStructuredClinicalExport
} from "@/services/structured-clinical-export.service";
import type { ClinicalExportType } from "@/generated/prisma/enums.ts";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

const exportSchema = z.object({
  format: z.enum(["txt", "pdf", "json", "copy_soap", "copy_full", "copy_summary"]).optional()
});

function mapLegacyFormat(format: string | undefined): ClinicalExportType {
  if (format === "pdf") return "PDF";
  if (format === "json") return "JSON";
  if (format === "txt") return "TXT";
  return "COPY_TEXT";
}

export async function POST(request: Request, context: RouteContext) {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  const onboardingResponse = await requirePilotOnboardingForApi(session);
  if (onboardingResponse) return onboardingResponse;

  const limited = enforceRateLimit(request, {
    namespace: "consultation-export-legacy-disabled",
    keyParts: [session.user.organizationId, session.user.id],
    limit: 60,
    windowMs: 60_000
  });

  if (limited) return limited;

  const { id } = await context.params;
  const payload = exportSchema.safeParse(await request.json().catch(() => ({})));
  const exportType = mapLegacyFormat(payload.success ? payload.data.format : undefined);
  const exists = await consultationExistsForExportAttempt(session, id);

  if (!exists) {
    return NextResponse.json({ message: "Consulta nao encontrada." }, { status: 404 });
  }

  await registerStructuredClinicalExport({
    session,
    request,
    consultationId: id,
    structuredDataId: null,
    exportType,
    status: "FAILED",
    isDraft: true,
    reviewStatus: "LEGACY_EXPORT_DISABLED",
    blockedReason: "Exportacao legada desativada para o piloto.",
    errorCode: "LEGACY_EXPORT_DISABLED"
  });

  return NextResponse.json(
    {
      message:
        "Exportação legada desativada. Use exportação estruturada com revisão clínica obrigatória."
    },
    { status: 410 }
  );
}

import { NextResponse } from "next/server";
import { getCurrentDoctorSession } from "@/lib/auth";
import { isPilotMode, requirePilotAdminForApi } from "@/lib/pilot";
import { buildPilotReport, getPilotMetrics } from "@/services/pilot.service";
import { writeAuditLog } from "@/services/audit.service";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  if (!isPilotMode()) {
    return NextResponse.json({ message: "Modo piloto inativo." }, { status: 404 });
  }

  const adminResponse = requirePilotAdminForApi(session);
  if (adminResponse) return adminResponse;

  const metrics = await getPilotMetrics(session.user.organizationId);
  const report = buildPilotReport(metrics);

  await writeAuditLog({
    action: "PILOT_REPORT_GENERATED",
    organizationId: session.user.organizationId,
    doctorId: session.user.id,
    request,
    entityType: "PilotReport",
    entityId: session.user.organizationId,
    metadata: {
      totalConsultations: metrics.totalConsultations,
      feedbackCount: metrics.feedbackCount,
      decision: metrics.decision
    }
  });

  return new Response(report, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="relatorio-piloto-anamnese-pro.md"`
    }
  });
}

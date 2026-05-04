import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentDoctorSession } from "@/lib/auth";
import { scopedConsultationWhere } from "@/lib/authorization";
import { requirePilotOnboardingForApi } from "@/lib/pilot";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/services/audit.service";

export const runtime = "nodejs";

const auditSchema = z.object({
  action: z.enum(["RECORDING_STARTED", "RECORDING_FINISHED", "AUDIO_UPLOADED", "AUDIO_DELETED"]),
  consultationId: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).optional()
});

export async function POST(request: Request) {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  const onboardingResponse = await requirePilotOnboardingForApi(session);
  if (onboardingResponse) return onboardingResponse;

  const payload = auditSchema.parse(await request.json());

  if (payload.consultationId) {
    const consultation = await prisma.consultation.findFirst({
      where: scopedConsultationWhere(session, { id: payload.consultationId }),
      select: { id: true }
    });

    if (!consultation) {
      return NextResponse.json({ message: "Consulta nao encontrada." }, { status: 404 });
    }
  }

  await writeAuditLog({
    action: payload.action,
    organizationId: session.user.organizationId,
    doctorId: session.user.id,
    consultationId: payload.consultationId,
    request,
    entityType: payload.consultationId ? "Consultation" : undefined,
    entityId: payload.consultationId,
    metadata: payload.metadata
  });

  if (payload.consultationId && payload.action === "RECORDING_FINISHED") {
    const durationSeconds = Number(payload.metadata?.durationSeconds ?? 0);

    if (Number.isFinite(durationSeconds) && durationSeconds > 0) {
      await prisma.consultation.update({
        where: { id: payload.consultationId },
        data: {
          recordingDurationSeconds: Math.round(durationSeconds)
        }
      });
    }
  }

  return NextResponse.json({ ok: true });
}

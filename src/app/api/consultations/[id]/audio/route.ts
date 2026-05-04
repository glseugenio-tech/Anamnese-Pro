import { NextResponse } from "next/server";
import { getCurrentDoctorSession } from "@/lib/auth";
import { scopedConsultationWhere } from "@/lib/authorization";
import { requirePilotOnboardingForApi } from "@/lib/pilot";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/services/audit.service";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

export async function DELETE(request: Request, context: RouteContext) {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  const onboardingResponse = await requirePilotOnboardingForApi(session);
  if (onboardingResponse) return onboardingResponse;

  const { id } = await context.params;
  const consultation = await prisma.consultation.findFirst({
    where: scopedConsultationWhere(session, { id }),
    select: { id: true }
  });

  if (!consultation) {
    return NextResponse.json({ message: "Consulta nao encontrada." }, { status: 404 });
  }

  await prisma.$transaction([
    prisma.audioFile.updateMany({
      where: {
        consultationId: id,
        organizationId: session.user.organizationId,
        ...(session.user.role === "DOCTOR" ? { doctorId: session.user.id } : {})
      },
      data: {
        stored: false,
        retainedUntil: null
      }
    }),
    prisma.consultation.update({
      where: { id },
      data: {
        audioStored: false,
        audioRetentionUntil: null,
        audioDeletedAt: new Date()
      }
    })
  ]);

  await writeAuditLog({
    action: "AUDIO_DELETED",
    organizationId: session.user.organizationId,
    doctorId: session.user.id,
    consultationId: id,
    request,
    entityType: "AudioFile",
    entityId: id,
    metadata: {
      permanent: true,
      contentStoredInMvp: false
    }
  });

  return NextResponse.json({ ok: true });
}

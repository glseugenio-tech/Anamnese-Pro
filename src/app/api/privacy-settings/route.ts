import { NextResponse } from "next/server";
import { getCurrentDoctorSession } from "@/lib/auth";
import { privacySettingsFormSchema } from "@/lib/form-schemas";
import { requirePilotOnboardingForApi } from "@/lib/pilot";
import { addDays, getOrCreatePrivacySettings } from "@/lib/privacy";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/services/audit.service";

export const runtime = "nodejs";

export async function PUT(request: Request) {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  const onboardingResponse = await requirePilotOnboardingForApi(session);
  if (onboardingResponse) return onboardingResponse;

  await getOrCreatePrivacySettings(session.user.id, session.user.organizationId);
  const payload = privacySettingsFormSchema.parse(await request.json());

  const settings = await prisma.privacySettings.update({
    where: { doctorId: session.user.id },
    data: payload
  });

  await prisma.consultation.updateMany({
    where: {
      organizationId: session.user.organizationId,
      ...(session.user.role === "DOCTOR" ? { doctorId: session.user.id } : {}),
      deletedAt: null
    },
    data: {
      transcriptRetentionUntil:
        payload.transcriptRetentionDays > 0
          ? addDays(new Date(), payload.transcriptRetentionDays)
          : new Date(),
      audioRetentionUntil:
        payload.audioRetentionDays > 0 && !payload.deleteAudioAfterTranscription
          ? addDays(new Date(), payload.audioRetentionDays)
          : null,
      audioStored: false
    }
  });

  await writeAuditLog({
    action: "PRIVACY_SETTINGS_UPDATED",
    organizationId: session.user.organizationId,
    doctorId: session.user.id,
    request,
    entityType: "PrivacySettings",
    entityId: settings.id,
    metadata: payload
  });

  return NextResponse.json({ settings });
}

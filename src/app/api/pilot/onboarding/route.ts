import { NextResponse } from "next/server";
import { getCurrentDoctorSession } from "@/lib/auth";
import { pilotOnboardingFormSchema } from "@/lib/form-schemas";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/services/audit.service";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  try {
    const payload = pilotOnboardingFormSchema.parse(await request.json());

    await prisma.$transaction([
      prisma.user.update({
        where: { id: session.user.id },
        data: { name: payload.name }
      }),
      prisma.pilotOnboarding.upsert({
        where: { doctorId: session.user.id },
        update: {
          organizationId: session.user.organizationId,
          crm: payload.crm,
          specialty: payload.specialty,
          careType: payload.careType,
          averageConsultationsPerWeek: payload.averageConsultationsPerWeek ?? null,
          documentationPain: payload.documentationPain,
          preferredNoteModel: payload.preferredNoteModel
        },
        create: {
          organizationId: session.user.organizationId,
          doctorId: session.user.id,
          crm: payload.crm,
          specialty: payload.specialty,
          careType: payload.careType,
          averageConsultationsPerWeek: payload.averageConsultationsPerWeek ?? null,
          documentationPain: payload.documentationPain,
          preferredNoteModel: payload.preferredNoteModel
        }
      })
    ]);

    await writeAuditLog({
      action: "PILOT_ONBOARDING_COMPLETED",
      organizationId: session.user.organizationId,
      doctorId: session.user.id,
      request,
      entityType: "PilotOnboarding",
      entityId: session.user.id,
      metadata: {
        specialty: payload.specialty,
        careType: payload.careType,
        preferredNoteModel: payload.preferredNoteModel
      }
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha ao salvar onboarding.";
    return NextResponse.json({ message }, { status: 400 });
  }
}

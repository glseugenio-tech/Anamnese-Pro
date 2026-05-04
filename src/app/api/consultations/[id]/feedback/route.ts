import { NextResponse } from "next/server";
import { getCurrentDoctorSession } from "@/lib/auth";
import { scopedConsultationWhere } from "@/lib/authorization";
import { pilotFeedbackFormSchema } from "@/lib/form-schemas";
import { requirePilotOnboardingForApi } from "@/lib/pilot";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/services/audit.service";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

export async function POST(request: Request, context: RouteContext) {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  const onboardingResponse = await requirePilotOnboardingForApi(session);
  if (onboardingResponse) return onboardingResponse;

  const { id } = await context.params;
  const consultation = await prisma.consultation.findFirst({
    where: scopedConsultationWhere(session, { id }),
    select: { id: true, organizationId: true, doctorId: true }
  });

  if (!consultation) {
    return NextResponse.json({ message: "Consulta nao encontrada." }, { status: 404 });
  }

  try {
    const payload = pilotFeedbackFormSchema.parse(await request.json());

    const feedback = await prisma.consultationFeedback.upsert({
      where: { consultationId: id },
      update: {
        transcriptionUseful: payload.transcriptionUseful,
        soapFaithful: payload.soapFaithful,
        hadHallucination: payload.hadHallucination,
        savedTime: payload.savedTime,
        missingFields: payload.missingFields || null,
        technicalLanguageAdequate: payload.technicalLanguageAdequate,
        usefulnessScore: payload.usefulnessScore,
        comments: payload.comments || null
      },
      create: {
        organizationId: consultation.organizationId,
        consultationId: consultation.id,
        doctorId: consultation.doctorId,
        transcriptionUseful: payload.transcriptionUseful,
        soapFaithful: payload.soapFaithful,
        hadHallucination: payload.hadHallucination,
        savedTime: payload.savedTime,
        missingFields: payload.missingFields || null,
        technicalLanguageAdequate: payload.technicalLanguageAdequate,
        usefulnessScore: payload.usefulnessScore,
        comments: payload.comments || null
      }
    });

    await writeAuditLog({
      action: "PILOT_FEEDBACK_SUBMITTED",
      organizationId: session.user.organizationId,
      doctorId: session.user.id,
      consultationId: id,
      request,
      entityType: "ConsultationFeedback",
      entityId: feedback.id,
      metadata: {
        usefulnessScore: payload.usefulnessScore,
        hadHallucination: payload.hadHallucination,
        soapFaithful: payload.soapFaithful,
        savedTime: payload.savedTime
      }
    });

    return NextResponse.json({ feedback });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Feedback invalido.";
    return NextResponse.json({ message }, { status: 400 });
  }
}

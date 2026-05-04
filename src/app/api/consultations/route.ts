import { NextResponse } from "next/server";
import { getCurrentDoctorSession } from "@/lib/auth";
import { AI_REVIEW_NOTICE } from "@/lib/constants";
import { requirePilotOnboardingForApi } from "@/lib/pilot";

export const runtime = "nodejs";

export async function POST() {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  const onboardingResponse = await requirePilotOnboardingForApi(session);
  if (onboardingResponse) return onboardingResponse;

  return NextResponse.json(
    {
      message:
        "Registre o consentimento do paciente antes de criar a consulta clinica.",
      requiredNotice: AI_REVIEW_NOTICE
    },
    { status: 409 }
  );
}

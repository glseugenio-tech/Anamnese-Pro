import { NextResponse } from "next/server";
import { getCurrentDoctorSession } from "@/lib/auth";
import { requirePilotOnboardingForApi } from "@/lib/pilot";
import { findPatientHistory } from "@/services/patient-history.service";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const session = await getCurrentDoctorSession();

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Nao autenticado." }, { status: 401 });
  }

  const onboardingResponse = await requirePilotOnboardingForApi(session);
  if (onboardingResponse) return onboardingResponse;

  const url = new URL(request.url);
  const name = url.searchParams.get("name")?.trim() ?? "";
  const cpf = url.searchParams.get("cpf")?.trim() ?? "";

  if (name.length < 3 && cpf.replace(/\D/g, "").length < 4) {
    return NextResponse.json({
      matched: false,
      matchCount: 0,
      primaryPatientName: "",
      suggestions: []
    });
  }

  const { summary } = await findPatientHistory(session, { name, cpf });

  return NextResponse.json(summary);
}

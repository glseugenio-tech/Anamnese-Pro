import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import type { DoctorSession } from "@/lib/auth";

export function isPilotMode() {
  return process.env.PILOT_MODE === "true";
}

export async function getPilotOnboarding(doctorId: string) {
  if (!isPilotMode()) return null;

  const { prisma } = await import("@/lib/prisma");

  return prisma.pilotOnboarding.findUnique({
    where: { doctorId }
  });
}

export async function requirePilotOnboarding(session: DoctorSession) {
  if (!isPilotMode()) return null;

  const onboarding = await getPilotOnboarding(session.user.id);

  if (!onboarding) {
    redirect("/onboarding");
  }

  return onboarding;
}

export async function requirePilotOnboardingForApi(session: DoctorSession) {
  if (!isPilotMode()) return null;

  const onboarding = await getPilotOnboarding(session.user.id);

  if (!onboarding) {
    return NextResponse.json(
      { message: "Complete o onboarding medico antes de usar o piloto." },
      { status: 428 }
    );
  }

  return null;
}

export function requirePilotAdmin(session: DoctorSession) {
  if (session.user.role !== "CLINIC_ADMIN") {
    redirect("/dashboard");
  }
}

export function requirePilotAdminForApi(session: DoctorSession) {
  if (session.user.role === "CLINIC_ADMIN") return null;

  return NextResponse.json(
    { message: "Acesso restrito ao administrador do piloto." },
    { status: 403 }
  );
}

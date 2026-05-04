import "server-only";

import { NextResponse } from "next/server";
import type { Prisma } from "@/generated/prisma/client.ts";
import type { DoctorSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export function scopedConsultationWhere(
  session: DoctorSession,
  where: Prisma.ConsultationWhereInput = {},
  options: { includeDeleted?: boolean } = {}
): Prisma.ConsultationWhereInput {
  return {
    ...where,
    organizationId: session.user.organizationId,
    ...(session.user.role === "DOCTOR" ? { doctorId: session.user.id } : {}),
    ...(options.includeDeleted ? {} : { deletedAt: null })
  };
}

export function scopedPatientWhere(
  session: DoctorSession,
  where: Prisma.PatientWhereInput = {}
): Prisma.PatientWhereInput {
  return {
    ...where,
    organizationId: session.user.organizationId,
    ...(session.user.role === "DOCTOR" ? { doctorId: session.user.id } : {})
  };
}

export async function requireConsultationAccess(
  session: DoctorSession,
  consultationId: string,
  options: { includeDeleted?: boolean } = {}
) {
  return prisma.consultation.findFirst({
    where: scopedConsultationWhere(session, { id: consultationId }, options),
    select: {
      id: true,
      organizationId: true,
      doctorId: true,
      recordingDurationSeconds: true,
      audioRetentionUntil: true,
      deletedAt: true
    }
  });
}

export function authorizationFailure(message = "Acesso nao autorizado.") {
  return NextResponse.json({ message }, { status: 403 });
}

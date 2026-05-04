import "server-only";

import type { AuditAction } from "@/generated/prisma/enums.ts";
import type { Prisma } from "@/generated/prisma/client.ts";
import { prisma } from "@/lib/prisma";
import { sanitizeAuditMetadata } from "@/lib/sensitive-data";
import { assertNoSensitiveClinicalDataInPersistedJson } from "@/lib/security/persisted-json-safety";

type AuditInput = {
  action: AuditAction;
  organizationId?: string | null;
  doctorId?: string | null;
  consultationId?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  request?: Request;
  metadata?: Record<string, unknown>;
};

function getIpAddress(request?: Request) {
  if (!request) {
    return null;
  }

  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    null
  );
}

export async function writeAuditLog({
  action,
  organizationId,
  doctorId,
  consultationId,
  entityType,
  entityId,
  request,
  metadata
}: AuditInput) {
  let resolvedOrganizationId = organizationId || null;
  const safeMetadata = metadata
    ? assertNoSensitiveClinicalDataInPersistedJson(
        sanitizeAuditMetadata(metadata),
        "AuditLog.metadata"
      ) as Prisma.InputJsonValue
    : undefined;

  if (!resolvedOrganizationId && doctorId) {
    const doctor = await prisma.user.findUnique({
      where: { id: doctorId },
      select: { organizationId: true }
    });

    resolvedOrganizationId = doctor?.organizationId || null;
  }

  await prisma.auditLog.create({
    data: {
      action,
      organizationId: resolvedOrganizationId,
      userId: doctorId || null,
      doctorId: doctorId || null,
      consultationId: consultationId || null,
      entityType: entityType || (consultationId ? "Consultation" : null),
      entityId: entityId || consultationId || doctorId || null,
      metadata: safeMetadata,
      ipAddress: getIpAddress(request),
      userAgent: request?.headers.get("user-agent") || null
    }
  });
}

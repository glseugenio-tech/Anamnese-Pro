import { NextResponse } from "next/server";
import { expiredSessionCookieOptions, getCurrentDoctorSession, SESSION_COOKIE } from "@/lib/auth";
import { writeAuditLog } from "@/services/audit.service";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const session = await getCurrentDoctorSession();
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", expiredSessionCookieOptions());

  if (session?.user?.id) {
    await writeAuditLog({
      action: "LOGOUT",
      organizationId: session.user.organizationId,
      doctorId: session.user.id,
      request,
      entityType: "Session",
      entityId: session.user.id
    });
  }

  return response;
}

import { NextResponse } from "next/server";
import { z } from "zod";
import {
  authorizeDoctor,
  createSessionToken,
  SESSION_COOKIE,
  sessionCookieOptions
} from "@/lib/auth";
import { enforceRateLimit } from "@/lib/rate-limit";
import { writeAuditLog } from "@/services/audit.service";

export const runtime = "nodejs";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, {
    namespace: "auth-login",
    limit: 10,
    windowMs: 60_000
  });

  if (limited) return limited;

  const payload = loginSchema.parse(await request.json());
  const user = await authorizeDoctor(payload.email, payload.password);

  if (!user) {
    await writeAuditLog({
      action: "LOGIN_FAILED",
      request,
      metadata: { email: payload.email.toLowerCase().trim() }
    });

    return NextResponse.json({ message: "Email ou senha invalidos." }, { status: 401 });
  }

  const token = await createSessionToken(user.id, user.organizationId, user.role);
  const response = NextResponse.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
      organizationName: user.organizationName
    }
  });

  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  await writeAuditLog({
    action: "LOGIN",
    doctorId: user.id,
    organizationId: user.organizationId,
    request
  });

  return response;
}

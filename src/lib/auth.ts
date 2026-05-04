import "server-only";

import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { env, getAuthSecretValue } from "@/lib/env";
import { prisma } from "@/lib/prisma";

export const SESSION_COOKIE = "clinical_ai_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 8;

export type DoctorSession = {
  user: {
    id: string;
    name: string;
    email: string;
    role: "DOCTOR" | "CLINIC_ADMIN";
    organizationId: string;
    organizationName: string;
  };
};

type AuthenticatedDoctor = DoctorSession["user"];

type SessionCookieOptions = {
  httpOnly: boolean;
  maxAge: number;
  path: string;
  sameSite: "lax";
  secure: boolean;
};

function getAuthSecret() {
  return new TextEncoder().encode(getAuthSecretValue());
}

function shouldUseSecureCookies() {
  try {
    return env.NODE_ENV === "production" && (env.FORCE_HTTPS || new URL(env.APP_URL).protocol === "https:");
  } catch {
    return env.NODE_ENV === "production" && env.FORCE_HTTPS;
  }
}

export function sessionCookieOptions(): SessionCookieOptions {
  return {
    httpOnly: true,
    maxAge: SESSION_TTL_SECONDS,
    path: "/",
    sameSite: "lax",
    secure: shouldUseSecureCookies()
  };
}

export function expiredSessionCookieOptions(): SessionCookieOptions {
  return {
    ...sessionCookieOptions(),
    maxAge: 0
  };
}

export async function authorizeDoctor(email: string, password: string) {
  const normalizedEmail = email.toLowerCase().trim();

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: {
      organization: {
        select: { id: true, name: true }
      }
    }
  });

  if (!user) {
    return null;
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);

  if (!passwordMatches || !["DOCTOR", "CLINIC_ADMIN"].includes(user.role)) {
    return null;
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    organizationId: user.organizationId,
    organizationName: user.organization.name
  } satisfies AuthenticatedDoctor;
}

export async function createSessionToken(
  userId: string,
  organizationId: string,
  role: DoctorSession["user"]["role"] = "DOCTOR"
) {
  return new SignJWT({ role, organizationId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(getAuthSecret());
}

export async function getCurrentDoctorSession(): Promise<DoctorSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;

  if (!token) {
    return null;
  }

  try {
    const { payload } = await jwtVerify(token, getAuthSecret());

    if (!payload.sub || !["DOCTOR", "CLINIC_ADMIN"].includes(String(payload.role))) {
      return null;
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        organizationId: true,
        organization: {
          select: { name: true }
        }
      }
    });

    if (!user || !["DOCTOR", "CLINIC_ADMIN"].includes(user.role)) {
      return null;
    }

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId,
        organizationName: user.organization.name
      }
    };
  } catch {
    return null;
  }
}

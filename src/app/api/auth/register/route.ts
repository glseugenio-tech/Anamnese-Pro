import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { env } from "@/lib/env";
import { registerFormSchema } from "@/lib/form-schemas";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

function slugify(value: string) {
  const base = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();

  return base || `org-${Date.now()}`;
}

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, {
    namespace: "auth-register",
    limit: 5,
    windowMs: 60_000
  });

  if (limited) return limited;

  try {
    const rawPayload = await request.json();
    const inviteCode =
      typeof rawPayload?.inviteCode === "string"
        ? rawPayload.inviteCode.trim()
        : request.headers.get("x-pilot-invite-code");
    const inviteRequired = env.PILOT_MODE || env.ALLOW_PUBLIC_REGISTRATION !== true;

    if (inviteRequired) {
      if (!env.PILOT_INVITE_CODE || inviteCode !== env.PILOT_INVITE_CODE) {
        return NextResponse.json(
          { message: "Cadastro restrito a medicos convidados para o piloto." },
          { status: 403 }
        );
      }
    }

    const payload = registerFormSchema.parse(rawPayload);
    const email = payload.email.toLowerCase().trim();

    const existing = await prisma.user.findUnique({
      where: { email },
      select: { id: true }
    });

    if (existing) {
      return NextResponse.json({ message: "Email ja cadastrado." }, { status: 409 });
    }

    const organizationSlug = `${slugify(payload.organizationName)}-${Date.now()}`;
    const passwordHash = await bcrypt.hash(payload.password, 12);

    const user = await prisma.user.create({
      data: {
        name: payload.name,
        email,
        passwordHash,
        organization: {
          create: {
            name: payload.organizationName,
            slug: organizationSlug
          }
        }
      },
      select: {
        id: true,
        name: true,
        email: true,
        organizationId: true
      }
    });

    await prisma.privacySettings.create({
      data: {
        organizationId: user.organizationId,
        doctorId: user.id,
        transcriptRetentionDays: 90,
        audioRetentionDays: 0,
        deleteAudioAfterTranscription: true
      }
    });

    await prisma.organizationMember.create({
      data: {
        organizationId: user.organizationId,
        userId: user.id,
        invitedEmail: user.email,
        role: "DOCTOR",
        status: "ACTIVE"
      }
    });

    return NextResponse.json({ user });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha ao cadastrar medico.";
    return NextResponse.json({ message }, { status: 400 });
  }
}

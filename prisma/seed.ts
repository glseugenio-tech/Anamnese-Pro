import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL
});

const prisma = new PrismaClient({ adapter });

async function main() {
  await prisma.plan.upsert({
    where: { code: "FREE" },
    update: {
      name: "Free",
      description: "Plano inicial com 5 consultas por mes.",
      monthlyPriceCents: 0,
      consultationLimit: 5,
      txtExportEnabled: true,
      pdfExportEnabled: false,
      jsonExportEnabled: false,
      advancedTemplatesEnabled: false,
      fullHistoryEnabled: false,
      audioUploadEnabled: false
    },
    create: {
      code: "FREE",
      name: "Free",
      description: "Plano inicial com 5 consultas por mes.",
      monthlyPriceCents: 0,
      consultationLimit: 5,
      txtExportEnabled: true,
      pdfExportEnabled: false,
      jsonExportEnabled: false,
      advancedTemplatesEnabled: false,
      fullHistoryEnabled: false,
      audioUploadEnabled: false
    }
  });

  await prisma.plan.upsert({
    where: { code: "PRO" },
    update: {
      name: "Pro",
      description: "Plano individual pago.",
      monthlyPriceCents: 9900,
      consultationLimit: null,
      fairUsePolicy: "Consultas ilimitadas com politica de uso justo.",
      txtExportEnabled: true,
      pdfExportEnabled: true,
      jsonExportEnabled: true,
      advancedTemplatesEnabled: true,
      fullHistoryEnabled: true,
      audioUploadEnabled: true,
      stripePriceId: process.env.STRIPE_PRICE_PRO_MONTHLY || null
    },
    create: {
      code: "PRO",
      name: "Pro",
      description: "Plano individual pago.",
      monthlyPriceCents: 9900,
      consultationLimit: null,
      fairUsePolicy: "Consultas ilimitadas com politica de uso justo.",
      txtExportEnabled: true,
      pdfExportEnabled: true,
      jsonExportEnabled: true,
      advancedTemplatesEnabled: true,
      fullHistoryEnabled: true,
      audioUploadEnabled: true,
      stripePriceId: process.env.STRIPE_PRICE_PRO_MONTHLY || null
    }
  });

  await prisma.plan.upsert({
    where: { code: "CLINIC" },
    update: {
      name: "Clinica",
      description: "Plano para clinicas.",
      monthlyPriceCents: 29900,
      consultationLimit: null,
      fairUsePolicy: "Consultas ilimitadas com politica de uso justo.",
      txtExportEnabled: true,
      pdfExportEnabled: true,
      jsonExportEnabled: true,
      advancedTemplatesEnabled: true,
      fullHistoryEnabled: true,
      audioUploadEnabled: true,
      multiDoctorEnabled: true,
      clinicDashboardEnabled: true,
      teamManagementEnabled: true,
      organizationAuditEnabled: true,
      stripePriceId: process.env.STRIPE_PRICE_CLINIC_MONTHLY || null
    },
    create: {
      code: "CLINIC",
      name: "Clinica",
      description: "Plano para clinicas.",
      monthlyPriceCents: 29900,
      consultationLimit: null,
      fairUsePolicy: "Consultas ilimitadas com politica de uso justo.",
      txtExportEnabled: true,
      pdfExportEnabled: true,
      jsonExportEnabled: true,
      advancedTemplatesEnabled: true,
      fullHistoryEnabled: true,
      audioUploadEnabled: true,
      multiDoctorEnabled: true,
      clinicDashboardEnabled: true,
      teamManagementEnabled: true,
      organizationAuditEnabled: true,
      stripePriceId: process.env.STRIPE_PRICE_CLINIC_MONTHLY || null
    }
  });

  const organization = await prisma.organization.upsert({
    where: { slug: "anamnese-ia-pro" },
    update: {
      name: "Anamnese IA Pro"
    },
    create: {
      id: "org_anamnese_ia_pro_demo",
      name: "Anamnese IA Pro",
      slug: "anamnese-ia-pro"
    }
  });

  const doctors = [
    {
      name: "Dra. Marina Costa",
      email: "medico@example.com",
      password: "medico123",
      role: "DOCTOR" as const
    },
    {
      name: "Dr. Gabriel Santos Eugenio",
      email: "gsantoseugenio@gmail.com",
      password: "559125",
      role: "CLINIC_ADMIN" as const
    }
  ];

  for (const doctor of doctors) {
    const passwordHash = await bcrypt.hash(doctor.password, 12);

    await prisma.user.upsert({
      where: { email: doctor.email },
      update: {
        organizationId: organization.id,
        name: doctor.name,
        passwordHash,
        role: doctor.role
      },
      create: {
        organizationId: organization.id,
        name: doctor.name,
        email: doctor.email,
        passwordHash,
        role: doctor.role
      }
    });

    const user = await prisma.user.findUniqueOrThrow({
      where: { email: doctor.email },
      select: { id: true }
    });

    await prisma.privacySettings.upsert({
      where: { doctorId: user.id },
      update: {},
      create: {
        organizationId: organization.id,
        doctorId: user.id,
        transcriptRetentionDays: 90,
        audioRetentionDays: 0
      }
    });

    await prisma.organizationMember.upsert({
      where: {
        organizationId_userId: {
          organizationId: organization.id,
          userId: user.id
        }
      },
      update: {
        role: doctor.role,
        status: "ACTIVE"
      },
      create: {
        organizationId: organization.id,
        userId: user.id,
        invitedEmail: doctor.email,
        role: doctor.role,
        status: "ACTIVE"
      }
    });

    console.log(`Usuario medico criado/atualizado: ${doctor.email}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

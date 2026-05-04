import { redirect } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { PilotOnboardingForm } from "@/components/PilotOnboardingForm";
import { isPilotMode } from "@/lib/pilot";
import { prisma } from "@/lib/prisma";
import { requireDoctorSession } from "@/lib/session";

export default async function PilotOnboardingPage() {
  const session = await requireDoctorSession();

  if (!isPilotMode()) {
    redirect("/dashboard");
  }

  const onboarding = await prisma.pilotOnboarding.findUnique({
    where: { doctorId: session.user.id }
  });

  return (
    <main className="app-page">
      <AppHeader userName={session.user.name ?? "Medico"} userRole={session.user.role} />

      <section className="dashboard-hero">
        <div>
          <p className="eyebrow">Acesso piloto</p>
          <h1>Configuracao inicial do medico</h1>
          <p className="muted">
            Preencha o perfil para liberar o uso assistido em ambiente controlado.
          </p>
        </div>
      </section>

      <section className="content-section narrow-section">
        <PilotOnboardingForm
          initialValues={{
            name: session.user.name ?? "",
            crm: onboarding?.crm ?? "",
            specialty: onboarding?.specialty ?? "",
            careType: onboarding?.careType ?? "",
            averageConsultationsPerWeek: onboarding?.averageConsultationsPerWeek ?? undefined,
            documentationPain: onboarding?.documentationPain ?? "",
            preferredNoteModel: onboarding?.preferredNoteModel ?? ""
          }}
        />
      </section>
    </main>
  );
}

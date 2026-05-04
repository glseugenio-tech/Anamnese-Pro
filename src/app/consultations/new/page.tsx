import { AppHeader } from "@/components/AppHeader";
import { ConsultationWorkspace } from "@/components/ConsultationWorkspace";
import { clinicalSpecialtyIds, type ClinicalSpecialtyId } from "@/lib/clinical-templates";
import { requirePilotOnboarding } from "@/lib/pilot";
import { requireDoctorSession } from "@/lib/session";
import { getOrganizationBillingStatus } from "@/services/billing.service";

type NewConsultationPageProps = {
  searchParams?: Promise<{
    specialty?: string;
  }>;
};

function isClinicalSpecialtyId(value: string | undefined): value is ClinicalSpecialtyId {
  return clinicalSpecialtyIds.includes(value as ClinicalSpecialtyId);
}

export default async function NewConsultationPage({ searchParams }: NewConsultationPageProps) {
  const session = await requireDoctorSession();
  await requirePilotOnboarding(session);
  const params = await searchParams;
  const initialSpecialty = isClinicalSpecialtyId(params?.specialty)
    ? params.specialty
    : undefined;
  const billing = await getOrganizationBillingStatus(session.user.organizationId);

  return (
    <main className="app-page">
      <AppHeader userName={session.user.name ?? "Médico"} userRole={session.user.role} />
      <ConsultationWorkspace billing={billing} initialSpecialty={initialSpecialty} />
    </main>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { scopedConsultationWhere } from "@/lib/authorization";
import { requirePilotOnboarding } from "@/lib/pilot";
import { prisma } from "@/lib/prisma";
import { requireDoctorSession } from "@/lib/session";

// LEGACY PIPELINE DISABLED IN DOCUMENTATION PILOT MODE.

type PipelinePageProps = {
  params: Promise<{
    id: string;
  }>;
};

export default async function ConsultationPipelinePage({ params }: PipelinePageProps) {
  const session = await requireDoctorSession();
  await requirePilotOnboarding(session);
  const { id } = await params;
  const consultation = await prisma.consultation.findFirst({
    where: scopedConsultationWhere(session, { id }),
    select: {
      id: true
    }
  });

  if (!consultation) {
    notFound();
  }

  return (
    <main className="app-page">
      <AppHeader userName={session.user.name ?? "Medico"} userRole={session.user.role} />

      <section className="workspace-header">
        <div>
          <p className="eyebrow">Modo piloto documental</p>
          <h1>Pipeline legado desativado</h1>
          <p className="muted">
            Pipeline clinico legado desativado no modo piloto documental. Use a aba de
            documentacao estruturada segura.
          </p>
        </div>
        <div className="workspace-actions">
          <Link className="ghost-action" href={`/consultations/${id}`}>
            <ArrowLeft aria-hidden size={17} />
            Voltar a consulta
          </Link>
        </div>
      </section>

      <section className="editor-panel">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Acesso bloqueado</p>
            <h2>Visualizacao antiga indisponivel</h2>
          </div>
          <ShieldCheck aria-hidden size={20} />
        </div>
        <p className="muted">
          O piloto documental usa somente o fluxo estruturado com verificacao de exibicao segura.
          Esta tela nao busca nem renderiza dados do pipeline antigo.
        </p>
      </section>
    </main>
  );
}

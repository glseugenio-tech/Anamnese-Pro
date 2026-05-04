import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BrainCircuit, FileText, ListChecks, MessageSquareText } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { scopedConsultationWhere } from "@/lib/authorization";
import { AI_REVIEW_NOTICE } from "@/lib/constants";
import { decryptText } from "@/lib/encryption";
import { requirePilotOnboarding } from "@/lib/pilot";
import { prisma } from "@/lib/prisma";
import { requireDoctorSession } from "@/lib/session";

type PipelinePageProps = {
  params: Promise<{
    id: string;
  }>;
};

const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short"
});

function parseEncryptedJson<T>(value: string | null | undefined, fallback: T): T {
  const decrypted = decryptText(value);

  if (!decrypted) {
    return fallback;
  }

  try {
    return JSON.parse(decrypted) as T;
  } catch {
    return fallback;
  }
}

function JsonBlock({ data }: { data: unknown }) {
  return <pre className="pipeline-json">{JSON.stringify(data, null, 2)}</pre>;
}

function TextBlock({ value }: { value: string }) {
  return <pre className="pipeline-text">{value || "nao informado"}</pre>;
}

export default async function ConsultationPipelinePage({ params }: PipelinePageProps) {
  const session = await requireDoctorSession();
  await requirePilotOnboarding(session);
  const { id } = await params;
  const consultation = await prisma.consultation.findFirst({
    where: scopedConsultationWhere(session, { id }),
    include: {
      clinicalPipelineRun: true
    }
  });

  if (!consultation) {
    notFound();
  }

  const patientName = decryptText(consultation.patientName) || "Paciente nao informado";
  const pipelineRun = consultation.clinicalPipelineRun;

  if (!pipelineRun) {
    return (
      <main className="app-page">
        <AppHeader userName={session.user.name ?? "Medico"} userRole={session.user.role} />
        <section className="workspace-header">
          <div>
            <p className="eyebrow">Pipeline clinico</p>
            <h1>Sem execucao registrada</h1>
            <p className="muted">
              Gere a nota SOAP da consulta para registrar transcricao limpa, entidades,
              lacunas e perguntas complementares.
            </p>
          </div>
          <Link className="primary-action" href={`/consultations/${id}`}>
            <ArrowLeft aria-hidden size={18} />
            Voltar
          </Link>
        </section>
      </main>
    );
  }

  const speakerSegments = parseEncryptedJson(pipelineRun.speakerSegments, []);
  const clinicalEntities = parseEncryptedJson(pipelineRun.clinicalEntities, {});
  const clinicalOrganization = parseEncryptedJson(pipelineRun.clinicalOrganization, {});
  const soapNote = parseEncryptedJson(pipelineRun.soapNote, {});
  const gaps = parseEncryptedJson(pipelineRun.gaps, { lacunas: [] });
  const complementaryQuestions = parseEncryptedJson(pipelineRun.complementaryQuestions, {
    alta: [],
    media: [],
    baixa: []
  });

  return (
    <main className="app-page">
      <AppHeader userName={session.user.name ?? "Medico"} userRole={session.user.role} />

      <section className="workspace-header">
        <div>
          <p className="eyebrow">Pipeline clinico estruturado</p>
          <h1>Auditoria da IA</h1>
          <p className="muted">
            Visualizacao das etapas usadas para transformar a transcricao em dados clinicos,
            SOAP, lacunas e perguntas sugeridas. {AI_REVIEW_NOTICE}
          </p>
        </div>
        <div className="workspace-actions">
          <Link className="ghost-action" href={`/consultations/${id}`}>
            <ArrowLeft aria-hidden size={17} />
            Consulta
          </Link>
        </div>
      </section>

      <section className="pipeline-summary">
        <article>
          <BrainCircuit aria-hidden size={20} />
          <div>
            <span>Paciente</span>
            <strong>{patientName}</strong>
          </div>
        </article>
        <article>
          <FileText aria-hidden size={20} />
          <div>
            <span>Prompt</span>
            <strong>{pipelineRun.promptVersion}</strong>
          </div>
        </article>
        <article>
          <ListChecks aria-hidden size={20} />
          <div>
            <span>Modelo</span>
            <strong>{pipelineRun.model}</strong>
          </div>
        </article>
        <article>
          <MessageSquareText aria-hidden size={20} />
          <div>
            <span>Atualizacao</span>
            <strong>{dateFormatter.format(pipelineRun.updatedAt)}</strong>
          </div>
        </article>
      </section>

      <section className="pipeline-grid">
        <article className="pipeline-panel wide">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Etapa 1</p>
              <h2>Transcricao bruta</h2>
            </div>
            <span className="review-chip">{pipelineRun.language}</span>
          </div>
          <TextBlock value={decryptText(pipelineRun.transcriptRaw)} />
          <div className="pipeline-meta">
            <span>Duracao: {pipelineRun.durationSeconds}s</span>
            <span>
              Confianca:{" "}
              {pipelineRun.transcriptionConfidence === null
                ? "nao informado"
                : pipelineRun.transcriptionConfidence}
            </span>
          </div>
          <h3>Segmentos de fala</h3>
          <JsonBlock data={speakerSegments} />
        </article>

        <article className="pipeline-panel wide">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Etapa 2</p>
              <h2>Transcricao limpa</h2>
            </div>
          </div>
          <TextBlock value={decryptText(pipelineRun.transcriptClean)} />
        </article>

        <article className="pipeline-panel">
          <p className="eyebrow">Etapa 3</p>
          <h2>Entidades extraidas</h2>
          <JsonBlock data={clinicalEntities} />
        </article>

        <article className="pipeline-panel">
          <p className="eyebrow">Etapa 4</p>
          <h2>Organizacao clinica</h2>
          <JsonBlock data={clinicalOrganization} />
        </article>

        <article className="pipeline-panel">
          <p className="eyebrow">Etapa 5</p>
          <h2>Nota SOAP</h2>
          <JsonBlock data={soapNote} />
        </article>

        <article className="pipeline-panel">
          <p className="eyebrow">Etapa 6</p>
          <h2>Lacunas</h2>
          <JsonBlock data={gaps} />
        </article>

        <article className="pipeline-panel wide">
          <p className="eyebrow">Etapa 7</p>
          <h2>Perguntas complementares</h2>
          <JsonBlock data={complementaryQuestions} />
        </article>
      </section>
    </main>
  );
}

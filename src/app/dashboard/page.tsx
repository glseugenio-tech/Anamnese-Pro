import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  FileText,
  Filter,
  Plus,
  Search,
  Send,
  Stethoscope,
  TimerReset
} from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { BillingStatusCard } from "@/components/BillingStatusCard";
import { ConsultationTable, type ConsultationTableRow } from "@/components/ConsultationTable";
import { MetricsCard } from "@/components/MetricsCard";
import { scopedConsultationWhere } from "@/lib/authorization";
import {
  clinicalSpecialtyIds,
  clinicalTemplates,
  type ClinicalSpecialtyId
} from "@/lib/clinical-templates";
import { applyTranscriptRetention, decryptConsultation } from "@/lib/consultations";
import { decryptText } from "@/lib/encryption";
import { requirePilotOnboarding } from "@/lib/pilot";
import { requireDoctorSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getOrganizationBillingStatus } from "@/services/billing.service";
import type { Prisma } from "@/generated/prisma/client";

type SearchParams = Record<string, string | string[] | undefined>;

type DashboardPageProps = {
  searchParams?: Promise<SearchParams>;
};

type DashboardStatus = "draft" | "transcribed" | "note_generated" | "reviewed" | "exported";
type DashboardStatusFilter = DashboardStatus | "";

const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short"
});

const dayFormatter = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short"
});

const monthFormatter = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric"
});

const statusValues: Record<
  DashboardStatus,
  Array<"DRAFT" | "SAVED" | "TRANSCRIBED" | "NOTE_GENERATED" | "REVIEWED" | "EXPORTED">
> = {
  draft: ["DRAFT"],
  transcribed: ["TRANSCRIBED"],
  note_generated: ["NOTE_GENERATED"],
  reviewed: ["REVIEWED"],
  exported: ["EXPORTED"]
};

function getParam(params: SearchParams | undefined, key: string) {
  const value = params?.[key];
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function formatDuration(seconds: number) {
  if (!seconds) return "0 min";

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  if (!minutes) return `${remainingSeconds}s`;
  if (!remainingSeconds) return `${minutes}min`;

  return `${minutes}min ${remainingSeconds}s`;
}

function parseDateStart(value: string) {
  return value ? new Date(`${value}T00:00:00`) : null;
}

function parseDateEnd(value: string) {
  return value ? new Date(`${value}T23:59:59.999`) : null;
}

function historyCutoffDate(fullHistory: boolean) {
  if (fullHistory) return null;

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 30);
  return cutoff;
}

function isClinicalSpecialtyId(value: string): value is ClinicalSpecialtyId {
  return clinicalSpecialtyIds.includes(value as ClinicalSpecialtyId);
}

function isDashboardStatusFilter(value: string): value is DashboardStatusFilter {
  return (
    value === "" ||
    value === "draft" ||
    value === "transcribed" ||
    value === "note_generated" ||
    value === "reviewed" ||
    value === "exported"
  );
}

function parseEncryptedJson<T>(value: string | null | undefined, fallback: T): T {
  const decrypted = decryptText(value);

  if (!decrypted) return fallback;

  try {
    return JSON.parse(decrypted) as T;
  } catch {
    return fallback;
  }
}

function hasCriticalGaps(gaps: string | null | undefined) {
  const parsed = parseEncryptedJson<{ lacunas?: Array<{ prioridade?: string }> }>(gaps, {
    lacunas: []
  });

  return parsed.lacunas?.some((gap) => gap.prioridade === "alta") ?? false;
}

function hasRedFlags(entities: string | null | undefined) {
  const parsed = parseEncryptedJson<{ red_flags?: Array<{ missing?: boolean; value?: string }> }>(
    entities,
    { red_flags: [] }
  );

  return parsed.red_flags?.some((flag) => !flag.missing && flag.value !== "nao informado") ?? false;
}

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const session = await requireDoctorSession();
  await requirePilotOnboarding(session);
  await applyTranscriptRetention(session.user.id, session.user.organizationId);
  const billingStatus = await getOrganizationBillingStatus(session.user.organizationId);

  const params = await searchParams;
  const query = getParam(params, "q");
  const dateFrom = getParam(params, "dateFrom");
  const dateTo = getParam(params, "dateTo");
  const specialtyParam = getParam(params, "specialty");
  const statusParam = getParam(params, "status");
  const selectedSpecialty = isClinicalSpecialtyId(specialtyParam) ? specialtyParam : "";
  const selectedStatus: DashboardStatusFilter = isDashboardStatusFilter(statusParam)
    ? statusParam
    : "";
  const createdAt: Prisma.DateTimeFilter<"Consultation"> = {};
  const fromDate = parseDateStart(dateFrom);
  const toDate = parseDateEnd(dateTo);
  const cutoffDate = historyCutoffDate(billingStatus.entitlements.fullHistory);

  if (fromDate) createdAt.gte = fromDate;
  if (cutoffDate && (!createdAt.gte || createdAt.gte < cutoffDate)) createdAt.gte = cutoffDate;
  if (toDate) createdAt.lte = toDate;

  const where: Prisma.ConsultationWhereInput = scopedConsultationWhere(session);

  if (selectedSpecialty) where.specialty = selectedSpecialty;
  if (selectedStatus) where.status = { in: statusValues[selectedStatus] };
  if (fromDate || toDate) where.createdAt = createdAt;

  const baseWhere: Prisma.ConsultationWhereInput = scopedConsultationWhere(session);
  if (cutoffDate) {
    baseWhere.createdAt = { gte: cutoffDate };
  }
  const now = new Date();
  const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthlyWhere: Prisma.ConsultationWhereInput = {
    ...baseWhere,
    createdAt: { gte: firstDayOfMonth }
  };

  const [
    consultations,
    totalConsultations,
    monthlyConsultations,
    reviewedThisMonth,
    exportedThisMonth,
    pendingReview,
    recordingAverage,
    monthlyPipelines
  ] = await Promise.all([
    prisma.consultation.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      take: 12,
      include: {
        consent: {
          select: { accepted: true, acceptedAt: true }
        },
        patientConsent: {
          select: { acceptedAt: true }
        },
        clinicalPipelineRun: {
          select: {
            clinicalEntities: true,
            gaps: true
          }
        }
      }
    }),
    prisma.consultation.count({ where: baseWhere }),
    prisma.consultation.count({ where: monthlyWhere }),
    prisma.consultation.count({
      where: {
        ...monthlyWhere,
        status: { in: ["REVIEWED", "EXPORTED"] }
      }
    }),
    prisma.consultation.count({
      where: {
        ...monthlyWhere,
        status: "EXPORTED"
      }
    }),
    prisma.consultation.count({
      where: {
        ...baseWhere,
        status: { in: ["TRANSCRIBED", "NOTE_GENERATED"] }
      }
    }),
    prisma.consultation.aggregate({
      _avg: { recordingDurationSeconds: true },
      where: {
        ...monthlyWhere,
        recordingDurationSeconds: { gt: 0 }
      }
    }),
    prisma.consultation.findMany({
      where: monthlyWhere,
      select: {
        clinicalPipelineRun: {
          select: {
            gaps: true
          }
        }
      }
    })
  ]);

  const normalizedQuery = normalizeText(query);
  const decryptedConsultations = consultations.map((consultation) => {
    const decrypted = decryptConsultation(consultation);
    const row: ConsultationTableRow = {
      id: consultation.id,
      patientName: decrypted.patientName,
      patientAge: decrypted.patientAge,
      date: dayFormatter.format(consultation.createdAt),
      specialty: decrypted.specialty,
      specialtyLabel:
        clinicalTemplates[decrypted.specialty as ClinicalSpecialtyId]?.label ?? "Clínica médica",
      chiefComplaint: decrypted.chiefComplaint,
      status: consultation.status,
      duration: formatDuration(consultation.recordingDurationSeconds),
      updatedAt: dateFormatter.format(consultation.updatedAt),
      hasRedFlags: hasRedFlags(consultation.clinicalPipelineRun?.clinicalEntities),
      pendingReview: ["TRANSCRIBED", "NOTE_GENERATED"].includes(consultation.status)
    };

    return row;
  });
  const visibleConsultations = normalizedQuery
    ? decryptedConsultations.filter((consultation) =>
        normalizeText(consultation.patientName || "").includes(normalizedQuery)
      )
    : decryptedConsultations;
  const averageRecordingSeconds = Math.round(recordingAverage._avg.recordingDurationSeconds ?? 0);
  const estimatedSavedMinutes = reviewedThisMonth * 8;
  const criticalGapCount = monthlyPipelines.filter((consultation) =>
    hasCriticalGaps(consultation.clinicalPipelineRun?.gaps)
  ).length;

  return (
    <main className="app-page">
      <AppHeader userName={session.user.name ?? "Médico"} userRole={session.user.role} />

      <section className="dashboard-hero">
        <div>
          <p className="eyebrow">Painel clínico</p>
          <h1>Dashboard médico</h1>
          <p className="muted">
            Visão operacional das consultas, notas geradas, revisões pendentes e lacunas
            clínicas relevantes.
          </p>
        </div>
        <div className="dashboard-hero-actions">
          <span className="doctor-chip">{totalConsultations} consultas no histórico</span>
          <Link href="/consultations/new" className="primary-action">
            <Plus aria-hidden size={18} />
            Nova consulta
          </Link>
        </div>
      </section>

      <section className="dashboard-metrics expanded" aria-label="Métricas do mês">
        <MetricsCard
          icon={<Stethoscope aria-hidden size={20} />}
          label={`consultas em ${monthFormatter.format(now)}`}
          value={monthlyConsultations}
        />
        <MetricsCard
          icon={<CheckCircle2 aria-hidden size={20} />}
          label="notas revisadas"
          value={reviewedThisMonth}
        />
        <MetricsCard
          icon={<Send aria-hidden size={20} />}
          label="notas exportadas"
          value={exportedThisMonth}
        />
        <MetricsCard
          icon={<Clock3 aria-hidden size={20} />}
          label="tempo médio de gravação"
          value={formatDuration(averageRecordingSeconds)}
        />
        <MetricsCard
          icon={<TimerReset aria-hidden size={20} />}
          label="tempo estimado economizado"
          value={`${estimatedSavedMinutes} min`}
          helper="8 min por nota revisada/exportada"
        />
        <MetricsCard
          icon={<AlertTriangle aria-hidden size={20} />}
          label="consultas com lacunas críticas"
          value={criticalGapCount}
        />
        <MetricsCard
          icon={<FileText aria-hidden size={20} />}
          label="consultas aguardando revisão"
          value={pendingReview}
        />
      </section>

      <section className="dashboard-filter-panel" aria-label="Filtros de consultas">
        <form className="dashboard-filters" method="GET">
          <label>
            <span>Buscar paciente</span>
            <div className="input-with-icon">
              <Search aria-hidden size={17} />
              <input name="q" placeholder="Nome do paciente" type="search" defaultValue={query} />
            </div>
          </label>
          <label>
            <span>De</span>
            <input name="dateFrom" type="date" defaultValue={dateFrom} />
          </label>
          <label>
            <span>Até</span>
            <input name="dateTo" type="date" defaultValue={dateTo} />
          </label>
          <label>
            <span>Especialidade</span>
            <select name="specialty" defaultValue={selectedSpecialty}>
              <option value="">Todas</option>
              {clinicalSpecialtyIds.map((specialtyId) => (
                <option key={specialtyId} value={specialtyId}>
                  {clinicalTemplates[specialtyId].label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Status</span>
            <select name="status" defaultValue={selectedStatus}>
              <option value="">Todos</option>
              <option value="draft">Rascunho</option>
              <option value="transcribed">Transcrita</option>
              <option value="note_generated">Nota gerada</option>
              <option value="reviewed">Revisada</option>
              <option value="exported">Exportada</option>
            </select>
          </label>
          <div className="filter-actions">
            <button className="primary-action" type="submit">
              <Filter aria-hidden size={17} />
              Filtrar
            </button>
            <Link className="ghost-action" href="/dashboard">
              Limpar
            </Link>
          </div>
        </form>
      </section>

      <section className="content-section dashboard-consultations">
        <div className="section-heading">
          <div>
            <h2>Consultas recentes</h2>
            <p className="muted">{visibleConsultations.length} resultado(s) no recorte atual.</p>
          </div>
          <Link href="/consultations" className="secondary-link">
            ver todas
          </Link>
        </div>

        <ConsultationTable
          compact
          rows={visibleConsultations}
          emptyDescription="Ajuste busca, data, especialidade ou status para ampliar os resultados."
          emptyTitle="Nenhuma consulta encontrada"
        />
      </section>

      <BillingStatusCard
        consultationLimit={billingStatus.usage.consultationLimit}
        currentPeriodEnd={billingStatus.subscription?.currentPeriodEnd}
        monthlyConsultations={billingStatus.usage.monthlyConsultations}
        nearLimit={billingStatus.usage.nearLimit}
        planCode={billingStatus.plan.code}
        planName={billingStatus.plan.name}
        remainingConsultations={billingStatus.usage.remainingConsultations}
      />
    </main>
  );
}

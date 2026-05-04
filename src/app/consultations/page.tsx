import Link from "next/link";
import { Filter, Plus, Search } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { ConsultationTable, type ConsultationTableRow } from "@/components/ConsultationTable";
import { scopedConsultationWhere } from "@/lib/authorization";
import {
  clinicalSpecialtyIds,
  clinicalTemplates,
  type ClinicalSpecialtyId
} from "@/lib/clinical-templates";
import { decryptConsultation } from "@/lib/consultations";
import { decryptText } from "@/lib/encryption";
import { requirePilotOnboarding } from "@/lib/pilot";
import { prisma } from "@/lib/prisma";
import { requireDoctorSession } from "@/lib/session";
import { getOrganizationBillingStatus } from "@/services/billing.service";
import type { Prisma } from "@/generated/prisma/client";

type SearchParams = Record<string, string | string[] | undefined>;

type ConsultationsPageProps = {
  searchParams?: Promise<SearchParams>;
};

type StatusFilter =
  | ""
  | "DRAFT"
  | "TRANSCRIBED"
  | "NOTE_GENERATED"
  | "REVIEWED"
  | "EXPORTED";

const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short"
});

const dayFormatter = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short"
});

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

function isStatusFilter(value: string): value is StatusFilter {
  return (
    value === "" ||
    value === "DRAFT" ||
    value === "TRANSCRIBED" ||
    value === "NOTE_GENERATED" ||
    value === "REVIEWED" ||
    value === "EXPORTED"
  );
}

function formatDuration(seconds: number) {
  if (!seconds) return "0 min";

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  if (!minutes) return `${remainingSeconds}s`;
  if (!remainingSeconds) return `${minutes}min`;

  return `${minutes}min ${remainingSeconds}s`;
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

function hasRedFlags(entities: string | null | undefined) {
  const parsed = parseEncryptedJson<{ red_flags?: Array<{ missing?: boolean; value?: string }> }>(
    entities,
    { red_flags: [] }
  );

  return parsed.red_flags?.some((flag) => !flag.missing && flag.value !== "nao informado") ?? false;
}

export default async function ConsultationsPage({ searchParams }: ConsultationsPageProps) {
  const session = await requireDoctorSession();
  await requirePilotOnboarding(session);
  const billing = await getOrganizationBillingStatus(session.user.organizationId);
  const params = await searchParams;
  const query = getParam(params, "q");
  const dateFrom = getParam(params, "dateFrom");
  const dateTo = getParam(params, "dateTo");
  const specialtyParam = getParam(params, "specialty");
  const statusParam = getParam(params, "status");
  const redFlagsOnly = getParam(params, "redFlags") === "true";
  const pendingOnly = getParam(params, "pendingReview") === "true";
  const selectedSpecialty = isClinicalSpecialtyId(specialtyParam) ? specialtyParam : "";
  const selectedStatus: StatusFilter = isStatusFilter(statusParam) ? statusParam : "";
  const createdAt: Prisma.DateTimeFilter<"Consultation"> = {};
  const fromDate = parseDateStart(dateFrom);
  const toDate = parseDateEnd(dateTo);
  const cutoffDate = historyCutoffDate(billing.entitlements.fullHistory);

  if (fromDate) createdAt.gte = fromDate;
  if (cutoffDate && (!createdAt.gte || createdAt.gte < cutoffDate)) createdAt.gte = cutoffDate;
  if (toDate) createdAt.lte = toDate;

  const where: Prisma.ConsultationWhereInput = scopedConsultationWhere(session);

  if (selectedSpecialty) where.specialty = selectedSpecialty;
  if (selectedStatus) where.status = selectedStatus;
  if (pendingOnly) where.status = { in: ["TRANSCRIBED", "NOTE_GENERATED"] };
  if (fromDate || toDate) where.createdAt = createdAt;

  const consultations = await prisma.consultation.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    take: 500,
    include: {
      consent: {
        select: { accepted: true, acceptedAt: true }
      },
      patientConsent: {
        select: { acceptedAt: true }
      },
      clinicalPipelineRun: {
        select: {
          clinicalEntities: true
        }
      }
    }
  });

  const rows: ConsultationTableRow[] = consultations.map((consultation) => {
    const decrypted = decryptConsultation(consultation);

    return {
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
  });
  const normalizedQuery = normalizeText(query);
  const filteredRows = rows.filter((row) => {
    if (normalizedQuery && !normalizeText(row.patientName || "").includes(normalizedQuery)) {
      return false;
    }

    if (redFlagsOnly && !row.hasRedFlags) {
      return false;
    }

    return true;
  });

  return (
    <main className="app-page">
      <AppHeader userName={session.user.name ?? "Médico"} userRole={session.user.role} />

      <section className="dashboard-hero">
        <div>
          <p className="eyebrow">Consultas</p>
          <h1>Lista de consultas</h1>
          <p className="muted">
            Busque por paciente, filtre por status clínico e priorize casos com revisão obrigatória ou
            revisão pendente.
          </p>
        </div>
        <div className="dashboard-hero-actions">
          <Link href="/consultations/new" className="primary-action">
            <Plus aria-hidden size={18} />
            Nova consulta
          </Link>
        </div>
      </section>

      {!billing.entitlements.fullHistory ? (
        <section className="billing-inline warning">
          <div>
            <p className="eyebrow">Histórico Free</p>
            <p>Este plano mostra consultas dos últimos 30 dias.</p>
          </div>
          <Link className="primary-action" href="/pricing">
            Liberar histórico completo
          </Link>
        </section>
      ) : null}

      <section className="dashboard-filter-panel" aria-label="Filtros de consultas">
        <form className="consultations-filters" method="GET">
          <label>
            <span>Paciente</span>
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
              <option value="DRAFT">Rascunho</option>
              <option value="TRANSCRIBED">Transcrita</option>
              <option value="NOTE_GENERATED">Nota gerada</option>
              <option value="REVIEWED">Revisada</option>
              <option value="EXPORTED">Exportada</option>
            </select>
          </label>
          <label className="checkbox-line filter-checkbox">
            <input name="redFlags" type="checkbox" value="true" defaultChecked={redFlagsOnly} />
            <span>Com revisão obrigatória</span>
          </label>
          <label className="checkbox-line filter-checkbox">
            <input
              name="pendingReview"
              type="checkbox"
              value="true"
              defaultChecked={pendingOnly}
            />
            <span>Pendente de revisão</span>
          </label>
          <div className="filter-actions">
            <button className="primary-action" type="submit">
              <Filter aria-hidden size={17} />
              Filtrar
            </button>
            <Link className="ghost-action" href="/consultations">
              Limpar
            </Link>
          </div>
        </form>
      </section>

      <section className="content-section">
        <div className="section-heading">
          <div>
            <h2>Todas as consultas</h2>
            <p className="muted">{filteredRows.length} resultado(s).</p>
          </div>
        </div>
        <ConsultationTable rows={filteredRows} />
      </section>
    </main>
  );
}

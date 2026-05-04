import Link from "next/link";
import { Copy, FileText } from "lucide-react";
import { ConsultationStatusBadge } from "@/components/ConsultationStatusBadge";
import { DashboardDeleteButton } from "@/components/DashboardDeleteButton";

export type ConsultationTableRow = {
  id: string;
  patientName: string;
  patientAge?: string;
  date: string;
  specialtyLabel: string;
  specialty: string;
  chiefComplaint: string;
  status: string;
  duration: string;
  updatedAt: string;
  hasRedFlags?: boolean;
  pendingReview?: boolean;
};

type ConsultationTableProps = {
  rows: ConsultationTableRow[];
  emptyTitle?: string;
  emptyDescription?: string;
  compact?: boolean;
};

export function ConsultationTable({
  rows,
  emptyTitle = "Nenhuma consulta encontrada",
  emptyDescription = "Ajuste os filtros ou crie uma nova consulta.",
  compact = false
}: ConsultationTableProps) {
  if (rows.length === 0) {
    return (
      <div className="empty-state">
        <FileText aria-hidden size={32} />
        <h3>{emptyTitle}</h3>
        <p>{emptyDescription}</p>
      </div>
    );
  }

  return (
    <div className={compact ? "dashboard-table consultation-table compact" : "dashboard-table consultation-table"}>
      <div className="dashboard-table-head consultation-table-head" aria-hidden>
        <span>Paciente</span>
        <span>Data</span>
        <span>Especialidade</span>
        <span>Queixa</span>
        <span>Status</span>
        <span>Duração</span>
        <span>Atualização</span>
        <span>Ações</span>
      </div>
      {rows.map((consultation) => (
        <article className="dashboard-consultation-row consultation-table-row" key={consultation.id}>
          <div className="patient-cell">
            <strong>{consultation.patientName || "Paciente não informado"}</strong>
            <p>{consultation.patientAge || "idade não informada"}</p>
          </div>
          <div>
            <span className="cell-label">Data</span>
            <strong>{consultation.date}</strong>
          </div>
          <div>
            <span className="cell-label">Especialidade</span>
            <strong>{consultation.specialtyLabel}</strong>
          </div>
          <div>
            <span className="cell-label">Queixa</span>
            <strong>{consultation.chiefComplaint || "não informada"}</strong>
            {consultation.hasRedFlags ? <p className="danger-text">revisão obrigatória</p> : null}
            {consultation.pendingReview ? <p>pendente de revisão</p> : null}
          </div>
          <div>
            <span className="cell-label">Status</span>
            <ConsultationStatusBadge status={consultation.status} />
          </div>
          <div>
            <span className="cell-label">Duração</span>
            <strong>{consultation.duration}</strong>
          </div>
          <div>
            <span className="cell-label">Atualização</span>
            <strong>{consultation.updatedAt}</strong>
          </div>
          <div className="row-actions">
            <Link className="row-action" href={`/consultations/${consultation.id}`}>
              <FileText aria-hidden size={15} />
              Detalhes
            </Link>
            <Link className="row-action" href={`/consultations/new?specialty=${consultation.specialty}`}>
              <Copy aria-hidden size={15} />
              Duplicar template
            </Link>
            <DashboardDeleteButton
              consultationId={consultation.id}
              patientName={consultation.patientName}
            />
          </div>
        </article>
      ))}
    </div>
  );
}

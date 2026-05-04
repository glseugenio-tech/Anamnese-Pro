import { CheckCircle2, ShieldAlert } from "lucide-react";

type PatientSummaryCardProps = {
  patientName: string;
  patientAge?: string;
  patientSex?: string;
  specialty: string;
  chiefComplaint?: string;
  consentAccepted: boolean;
  consentAcceptedAt?: string;
  recordingDuration?: string;
};

const sexLabels: Record<string, string> = {
  FEMALE: "Feminino",
  MALE: "Masculino",
  OTHER: "Outro",
  NOT_INFORMED: "Não informado"
};

export function PatientSummaryCard({
  patientName,
  patientAge,
  patientSex,
  specialty,
  chiefComplaint,
  consentAccepted,
  consentAcceptedAt,
  recordingDuration
}: PatientSummaryCardProps) {
  return (
    <article className="patient-summary-card">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Paciente</p>
          <h2>{patientName || "Paciente não informado"}</h2>
        </div>
        <span className={consentAccepted ? "consent-status compact" : "recording-badge"}>
          {consentAccepted ? <CheckCircle2 aria-hidden size={16} /> : <ShieldAlert aria-hidden size={16} />}
          {consentAccepted ? "Consentido" : "Sem consentimento aceito"}
        </span>
      </div>
      <dl className="summary-grid">
        <div>
          <dt>Idade</dt>
          <dd>{patientAge || "não informado"}</dd>
        </div>
        <div>
          <dt>Sexo</dt>
          <dd>{sexLabels[patientSex || "NOT_INFORMED"] ?? "não informado"}</dd>
        </div>
        <div>
          <dt>Especialidade</dt>
          <dd>{specialty}</dd>
        </div>
        <div>
          <dt>Queixa principal</dt>
          <dd>{chiefComplaint || "não informada"}</dd>
        </div>
        <div>
          <dt>Consentimento</dt>
          <dd>{consentAcceptedAt || "não registrado"}</dd>
        </div>
        <div>
          <dt>Áudio</dt>
          <dd>{recordingDuration || "0 min"}</dd>
        </div>
      </dl>
    </article>
  );
}

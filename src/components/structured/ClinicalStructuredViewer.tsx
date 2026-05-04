import type { ClinicalStructuredData } from "@/lib/clinical-structured/schemas/clinical-structured.schema";
import { ConfidenceBadge } from "@/components/structured/ConfidenceBadge";
import { MissingDataChecklist } from "@/components/structured/MissingDataChecklist";
import { SourceQuote } from "@/components/structured/SourceQuote";
import { getChiefComplaintQuoteForDisplay } from "@/lib/clinical-structured/display-accessors";

type ClinicalStructuredViewerProps = {
  data: ClinicalStructuredData;
  safeToDisplay: boolean;
};

function ValueGrid({
  items
}: {
  items: Array<{ label: string; value: string | number | null }>;
}) {
  return (
    <dl className="structured-value-grid">
      {items.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd>{item.value ?? "não informado"}</dd>
        </div>
      ))}
    </dl>
  );
}

function SimpleList({ items }: { items: string[] }) {
  if (!items.length) return <p className="muted">não informado</p>;
  return (
    <ul className="clinical-list">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export function ClinicalStructuredViewer({ data, safeToDisplay }: ClinicalStructuredViewerProps) {
  if (safeToDisplay !== true) {
    return <p className="alert error">Conteudo bloqueado pelo modo documental seguro.</p>;
  }

  return (
    <div className="clinical-structured-viewer">
      <section className="structured-section">
        <h3>Identificação</h3>
        <ValueGrid
          items={[
            { label: "Paciente", value: data.patient.name },
            { label: "Idade", value: data.patient.age },
            { label: "Sexo", value: data.patient.sex },
            { label: "CPF", value: data.patient.cpf },
            { label: "CNS", value: data.patient.cns },
            { label: "Profissional", value: data.professional.name },
            { label: "Conselho", value: `${data.professional.council} ${data.professional.council_number}` },
            { label: "Unidade", value: data.facility.name }
          ]}
        />
      </section>

      <section className="structured-section">
        <h3>Queixa principal</h3>
        <p>{data.consultation.chief_complaint.value}</p>
        <ConfidenceBadge value={data.consultation.chief_complaint.confidence} />
        <SourceQuote quote={getChiefComplaintQuoteForDisplay(data)} />
      </section>

      <section className="structured-section">
        <h3>HDA</h3>
        <p>{data.clinical_data.history_present_illness.summary}</p>
        <SimpleList
          items={data.clinical_data.history_present_illness.timeline.map(
            (item) => `${item.time_reference}: ${item.event}`
          )}
        />
      </section>

      <section className="structured-section">
        <h3>Sintomas</h3>
        <SimpleList
          items={data.clinical_data.symptoms.positive.map(
            (symptom) => `${symptom.name}: ${symptom.details} (${symptom.confidence})`
          )}
        />
        <SimpleList
          items={data.clinical_data.symptoms.negative.map(
            (symptom) => `Negado: ${symptom.name} (${symptom.confidence})`
          )}
        />
      </section>

      <section className="structured-section">
        <h3>Antecedentes</h3>
        <SimpleList
          items={data.clinical_data.past_medical_history.map((item) =>
            [item.value, item.details].filter(Boolean).join(" - ")
          )}
        />
      </section>

      <section className="structured-section">
        <h3>Medicamentos</h3>
        <SimpleList
          items={data.clinical_data.medications.map(
            (item) => `${item.name} ${item.dose} ${item.frequency} (${item.confidence})`
          )}
        />
      </section>

      <section className="structured-section">
        <h3>Alergias</h3>
        <SimpleList
          items={data.clinical_data.allergies.map(
            (item) => `${item.substance}: ${item.reaction} (${item.confidence})`
          )}
        />
      </section>

      <section className="structured-section">
        <h3>Dados objetivos</h3>
        <SimpleList
          items={data.clinical_data.vital_signs.map(
            (item) => `${item.type}: ${item.value} (${item.confidence})`
          )}
        />
      </section>

      <section className="structured-section">
        <h3>Segurança documental</h3>
        <SimpleList
          items={data.risk_and_safety.red_flags.length ? ["Itens sensíveis ocultos no modo documental."] : []}
        />
      </section>

      <section className="structured-section">
        <h3>Lacunas</h3>
        <MissingDataChecklist items={data.risk_and_safety.missing_data} />
      </section>

      <section className="structured-section wide">
        <h3>SOAP</h3>
        <div className="soap-preview-grid">
          <p>S: {data.soap.S}</p>
          <p>O: {data.soap.O}</p>
          <p>A: {data.soap.A}</p>
          <p>P: {data.soap.P}</p>
        </div>
      </section>
    </div>
  );
}

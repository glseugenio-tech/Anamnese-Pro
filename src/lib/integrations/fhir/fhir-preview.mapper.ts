import type { ClinicalStructuredData } from "@/lib/clinical-structured/schemas/clinical-structured.schema";

type FhirPreviewResource = {
  resourceType: string;
  id: string;
  [key: string]: unknown;
};

export type FhirStructuredPreview = {
  integration_level: "level_2_structured_export_only";
  official_submission: false;
  notice: string;
  fhir_version_target: "R4/R5 approximate_preview";
  resources: FhirPreviewResource[];
  limitations: string[];
};

function text(value: string) {
  return value === "não informado" ? undefined : value;
}

export function mapClinicalStructuredDataToFhirPreview(
  structuredData: ClinicalStructuredData
): FhirStructuredPreview {
  const consultationId = structuredData.consultation.consultation_id;
  const patientId = `patient-preview-${consultationId}`;
  const practitionerId = `practitioner-preview-${consultationId}`;
  const encounterId = `encounter-preview-${consultationId}`;
  const compositionId = `composition-preview-${consultationId}`;

  const patient: FhirPreviewResource = {
    resourceType: "Patient",
    id: patientId,
    name: text(structuredData.patient.name)
      ? [{ text: structuredData.patient.name }]
      : [{ text: "não informado" }],
    gender:
      structuredData.patient.sex === "masculino"
        ? "male"
        : structuredData.patient.sex === "feminino"
          ? "female"
          : structuredData.patient.sex === "outro"
            ? "other"
            : "unknown",
    birthDate: structuredData.patient.birth_date
  };

  const practitioner: FhirPreviewResource = {
    resourceType: "Practitioner",
    id: practitionerId,
    name: [{ text: structuredData.professional.name }],
    qualification: [
      {
        code: {
          text: [
            structuredData.professional.council,
            structuredData.professional.council_number
          ]
            .filter((value) => value && value !== "não informado")
            .join(" ")
        }
      }
    ]
  };

  const encounter: FhirPreviewResource = {
    resourceType: "Encounter",
    id: encounterId,
    status: "finished",
    class: {
      code: structuredData.consultation.setting
    },
    subject: { reference: `Patient/${patientId}` },
    participant: [{ individual: { reference: `Practitioner/${practitionerId}` } }],
    period: {
      start: structuredData.consultation.date
    },
    reasonCode: [{ text: structuredData.consultation.chief_complaint.value }]
  };

  const composition: FhirPreviewResource = {
    resourceType: "Composition",
    id: compositionId,
    status: structuredData.review.reviewed_by_physician ? "final" : "preliminary",
    type: { text: "Anamnese assistida por IA - preview" },
    subject: { reference: `Patient/${patientId}` },
    encounter: { reference: `Encounter/${encounterId}` },
    date: structuredData.metadata.generated_at,
    author: [{ reference: `Practitioner/${practitionerId}` }],
    title: "Documentação clínica estruturada - preview",
    section: [
      { title: "Subjetivo", text: { status: "generated", div: structuredData.soap.S } },
      { title: "Objetivo", text: { status: "generated", div: structuredData.soap.O } },
      { title: "Avaliação", text: { status: "generated", div: structuredData.soap.A } },
      { title: "Plano", text: { status: "generated", div: structuredData.soap.P } }
    ]
  };

  const documentReference: FhirPreviewResource = {
    resourceType: "DocumentReference",
    id: `document-reference-preview-${consultationId}`,
    status: structuredData.review.reviewed_by_physician ? "current" : "draft",
    subject: { reference: `Patient/${patientId}` },
    content: [
      {
        attachment: {
          contentType: "text/plain",
          title: "Texto clínico para revisão e cópia manual",
          data: structuredData.export_texts.short_summary
        }
      }
    ]
  };

  const observations = structuredData.clinical_data.vital_signs.map<FhirPreviewResource>(
    (vitalSign, index) => ({
      resourceType: "Observation",
      id: `observation-preview-${consultationId}-${index + 1}`,
      status: "preliminary",
      code: { text: vitalSign.type },
      subject: { reference: `Patient/${patientId}` },
      encounter: { reference: `Encounter/${encounterId}` },
      valueString: vitalSign.value,
      note: [{ text: `Fonte: ${vitalSign.source_quote}; confiança: ${vitalSign.confidence}` }]
    })
  );

  return {
    integration_level: "level_2_structured_export_only",
    official_submission: false,
    notice:
      "Preview FHIR conceitual para interoperabilidade futura. Não envia dados, não substitui prontuário oficial e não afirma conformidade oficial.",
    fhir_version_target: "R4/R5 approximate_preview",
    resources: [patient, practitioner, encounter, composition, documentReference, ...observations],
    limitations: [
      "Não há servidor FHIR real neste nível.",
      "Não há submissão oficial ao e-SUS APS.",
      "O preview deve ser homologado antes de qualquer integração automatizada.",
      "Documento gerado com apoio de IA e sujeito à revisão profissional obrigatória."
    ]
  };
}

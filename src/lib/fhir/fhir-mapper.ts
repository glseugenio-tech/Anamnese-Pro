import type { ClinicalEntities } from "@/lib/clinical-pipeline-schemas";

type FhirMapperInput = {
  ids: {
    consultationId: string;
    patientId?: string | null;
    doctorId: string;
    organizationId: string;
  };
  patient: {
    name?: string;
    age?: string;
    sex?: string;
  };
  practitioner: {
    name?: string;
    email?: string;
  };
  organization: {
    name?: string;
  };
  consultation: {
    specialtyLabel: string;
    chiefComplaint?: string;
    createdAt: Date;
    updatedAt: Date;
    reviewedAt?: Date | null;
    status: string;
  };
  soap: {
    subjective?: string;
    objective?: string;
    assessment?: string;
    plan?: string;
  };
  transcript?: string;
  clinicalEntities?: Partial<ClinicalEntities>;
  missingData?: Array<{ dado_faltante?: string; prioridade?: string; pergunta_sugerida?: string }>;
};

function cleanId(value: string) {
  return value.replace(/[^A-Za-z0-9.-]/g, "-");
}

function fallback(value: string | undefined | null) {
  return value?.trim() || "nao informado";
}

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function narrative(value: string | undefined | null) {
  return `<div xmlns="http://www.w3.org/1999/xhtml">${escapeXml(fallback(value))}</div>`;
}

function mapGender(value: string | undefined) {
  if (value === "FEMALE") return "female";
  if (value === "MALE") return "male";
  if (value === "OTHER") return "other";
  return "unknown";
}

function reference(resourceType: string, id: string) {
  return `${resourceType}/${id}`;
}

function nonMissingEntityValue(entity: unknown) {
  if (!entity || typeof entity !== "object") return null;

  const candidate = entity as { value?: string; missing?: boolean; source_quote?: string };

  if (candidate.missing || !candidate.value || candidate.value === "nao informado") {
    return null;
  }

  return candidate;
}

export function mapConsultationToFhirPreview(input: FhirMapperInput) {
  const patientId = cleanId(input.ids.patientId || `patient-${input.ids.consultationId}`);
  const practitionerId = cleanId(input.ids.doctorId);
  const encounterId = cleanId(input.ids.consultationId);
  const organizationId = cleanId(input.ids.organizationId);
  const compositionId = `composition-${encounterId}`;
  const documentReferenceId = `document-${encounterId}`;
  const generatedAt = new Date().toISOString();
  const reviewed = Boolean(input.consultation.reviewedAt);
  const entries: Array<{ resource: Record<string, unknown> }> = [];

  const patient = {
    resourceType: "Patient",
    id: patientId,
    name: [{ text: fallback(input.patient.name) }],
    gender: mapGender(input.patient.sex),
    extension: input.patient.age
      ? [
          {
            url: "https://anamnese-ia-pro.local/fhir/StructureDefinition/reported-age",
            valueString: input.patient.age
          }
        ]
      : undefined
  };

  const practitioner = {
    resourceType: "Practitioner",
    id: practitionerId,
    name: [{ text: fallback(input.practitioner.name) }],
    telecom: input.practitioner.email
      ? [{ system: "email", value: input.practitioner.email }]
      : undefined
  };

  const organization = {
    resourceType: "Organization",
    id: organizationId,
    name: fallback(input.organization.name)
  };

  const encounter = {
    resourceType: "Encounter",
    id: encounterId,
    status: reviewed ? "finished" : "in-progress",
    class: {
      system: "http://terminology.hl7.org/CodeSystem/v3-ActCode",
      code: "AMB",
      display: "ambulatory"
    },
    subject: { reference: reference("Patient", patientId) },
    serviceProvider: { reference: reference("Organization", organizationId) },
    participant: [
      {
        individual: { reference: reference("Practitioner", practitionerId) }
      }
    ],
    period: {
      start: input.consultation.createdAt.toISOString(),
      end: input.consultation.updatedAt.toISOString()
    },
    reasonCode: [
      {
        text: fallback(input.consultation.chiefComplaint)
      }
    ]
  };

  const composition = {
    resourceType: "Composition",
    id: compositionId,
    status: reviewed ? "final" : "preliminary",
    type: {
      text: "Nota clinica SOAP"
    },
    subject: { reference: reference("Patient", patientId) },
    encounter: { reference: reference("Encounter", encounterId) },
    date: generatedAt,
    author: [{ reference: reference("Practitioner", practitionerId) }],
    title: `Nota SOAP - ${input.consultation.specialtyLabel}`,
    section: [
      { title: "S - Subjetivo / HDA", text: { status: "generated", div: narrative(input.soap.subjective) } },
      { title: "O - Objetivo", text: { status: "generated", div: narrative(input.soap.objective) } },
      { title: "A - Avaliacao provisoria", text: { status: "generated", div: narrative(input.soap.assessment) } },
      { title: "P - Plano para revisao", text: { status: "generated", div: narrative(input.soap.plan) } }
    ]
  };

  const documentReference = {
    resourceType: "DocumentReference",
    id: documentReferenceId,
    status: "current",
    docStatus: reviewed ? "final" : "preliminary",
    type: { text: "Nota clinica SOAP gerada com apoio de IA" },
    category: [{ text: "clinical-note" }],
    subject: { reference: reference("Patient", patientId) },
    context: {
      encounter: [{ reference: reference("Encounter", encounterId) }]
    },
    author: [{ reference: reference("Practitioner", practitionerId) }],
    date: generatedAt,
    content: [
      {
        attachment: {
          contentType: "text/plain",
          title: "Nota SOAP",
          data: Buffer.from(
            [
              input.soap.subjective,
              input.soap.objective,
              input.soap.assessment,
              input.soap.plan
            ]
              .map(fallback)
              .join("\n\n")
          ).toString("base64")
        }
      }
    ]
  };

  entries.push(
    { resource: patient },
    { resource: practitioner },
    { resource: organization },
    { resource: encounter },
    { resource: composition },
    { resource: documentReference }
  );

  const vitalEntities = input.clinicalEntities?.sinais_vitais_mencionados ?? [];
  vitalEntities
    .map(nonMissingEntityValue)
    .filter(Boolean)
    .forEach((entity, index) => {
      entries.push({
        resource: {
          resourceType: "Observation",
          id: `observation-vital-${encounterId}-${index + 1}`,
          status: reviewed ? "final" : "preliminary",
          code: { text: "Sinal vital mencionado no relato" },
          subject: { reference: reference("Patient", patientId) },
          encounter: { reference: reference("Encounter", encounterId) },
          effectiveDateTime: input.consultation.createdAt.toISOString(),
          valueString: entity?.value,
          note: entity?.source_quote ? [{ text: entity.source_quote }] : undefined
        }
      });
    });

  if (input.soap.objective && input.soap.objective !== "nao informado") {
    entries.push({
      resource: {
        resourceType: "Observation",
        id: `observation-objective-${encounterId}`,
        status: reviewed ? "final" : "preliminary",
        code: { text: "Dado objetivo relatado" },
        subject: { reference: reference("Patient", patientId) },
        encounter: { reference: reference("Encounter", encounterId) },
        effectiveDateTime: input.consultation.createdAt.toISOString(),
        valueString: input.soap.objective
      }
    });
  }

  return {
    resourceType: "Bundle",
    type: "collection",
    timestamp: generatedAt,
    meta: {
      tag: [
        {
          system: "https://anamnese-ia-pro.local/fhir/tags",
          code: "preview-only",
          display: "FHIR preview aproximado; nao enviar a servidor clinico sem validacao"
        }
      ]
    },
    entry: entries
  };
}

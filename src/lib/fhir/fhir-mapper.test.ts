import { describe, expect, it } from "vitest";
import { mapConsultationToFhirPreview } from "@/lib/fhir/fhir-mapper";

describe("FHIR preview mapper", () => {
  it("cria recursos aproximados para interoperabilidade futura", () => {
    const bundle = mapConsultationToFhirPreview({
      ids: {
        consultationId: "consultation-1",
        patientId: "patient-1",
        doctorId: "doctor-1",
        organizationId: "org-1"
      },
      patient: {
        name: "Paciente Teste",
        age: "45",
        sex: "FEMALE"
      },
      practitioner: {
        name: "Dra. Ana",
        email: "ana@example.com"
      },
      organization: {
        name: "Clinica Teste"
      },
      consultation: {
        specialtyLabel: "Cardiologia",
        chiefComplaint: "dor toracica",
        createdAt: new Date("2026-05-01T10:00:00.000Z"),
        updatedAt: new Date("2026-05-01T11:00:00.000Z"),
        reviewedAt: new Date("2026-05-01T11:30:00.000Z"),
        status: "REVIEWED"
      },
      soap: {
        subjective: "Dor toracica.",
        objective: "PA elevada referida.",
        assessment: "Hipoteses a considerar.",
        plan: "Revisao medica."
      },
      clinicalEntities: {
        sinais_vitais_mencionados: [
          {
            value: "PA elevada",
            source_quote: "pressao alta",
            confidence: "alta",
            needs_review: true,
            missing: false
          }
        ]
      }
    });

    const resourceTypes = bundle.entry.map((entry) => entry.resource.resourceType);

    expect(bundle.resourceType).toBe("Bundle");
    expect(resourceTypes).toContain("Patient");
    expect(resourceTypes).toContain("Encounter");
    expect(resourceTypes).toContain("Practitioner");
    expect(resourceTypes).toContain("DocumentReference");
    expect(resourceTypes).toContain("Composition");
    expect(resourceTypes).toContain("Observation");
  });
});

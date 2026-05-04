import { describe, expect, it } from "vitest";
import {
  assertSafeForFinalExport,
  validateStructuredClinicalSafety
} from "@/lib/clinical-safety/clinical-safety.guard";
import { makeClinicalStructuredData } from "@/tests/fixtures/clinical-structured";

describe("structured clinical safety guard", () => {
  it("bloqueia diagnostico definitivo gerado por IA e sanitiza avaliacao", () => {
    const data = makeClinicalStructuredData({
      soap: {
        ...makeClinicalStructuredData().soap,
        A: "Diagnóstico: infarto agudo do miocárdio."
      },
      export_texts: {
        ...makeClinicalStructuredData().export_texts,
        copy_to_esus_text: "AVALIAÇÃO:\nDiagnóstico: infarto agudo do miocárdio."
      }
    });

    const result = validateStructuredClinicalSafety(data, {
      reviewedByPhysician: false,
      allowedIdentifiers: {
        crm: "12345"
      }
    });

    expect(result.blocked).toBe(true);
    expect(result.findings.some((finding) => finding.code === "autonomous_diagnosis")).toBe(true);
    expect(result.sanitizedData.soap.A).toContain("Campo reservado");
    expect(result.sanitizedData.consultation.chief_complaint.needs_review).toBe(true);
  });

  it("bloqueia prescricao autonoma no rascunho IA e nao permite exportacao final sem revisao", () => {
    const data = makeClinicalStructuredData({
      soap: {
        ...makeClinicalStructuredData().soap,
        P: "Prescrever AAS 100mg uma vez ao dia."
      },
      export_texts: {
        ...makeClinicalStructuredData().export_texts,
        copy_to_esus_text: "PLANO:\nPrescrever AAS 100mg uma vez ao dia."
      }
    });

    const result = validateStructuredClinicalSafety(data, {
      reviewedByPhysician: false,
      allowedIdentifiers: {
        crm: "12345"
      }
    });

    expect(result.findings.some((finding) => finding.code === "autonomous_prescription")).toBe(true);
    expect(result.blocked).toBe(true);
    expect(result.sanitizedData.soap.P).not.toContain("AAS 100mg");
    expect(() => assertSafeForFinalExport(data, { crm: "12345" })).toThrow(
      "Exportação final exige revisão profissional."
    );
  });

  it("permite medicamento em uso relatado pelo paciente", () => {
    const data = makeClinicalStructuredData({
      clinical_data: {
        ...makeClinicalStructuredData().clinical_data,
        medications: [
          {
            name: "losartana",
            dose: "50mg",
            frequency: "não informado",
            source_quote: "Paciente relata uso prévio de losartana 50mg.",
            confidence: "alta",
            needs_review: false
          }
        ]
      }
    });

    const result = validateStructuredClinicalSafety(data, {
      reviewedByPhysician: false,
      allowedIdentifiers: {
        crm: "12345"
      }
    });

    expect(result.blocked).toBe(false);
    expect(result.sanitizedData.clinical_data.medications[0]?.name).toBe("losartana");
    expect(result.findings.some((finding) => finding.code === "autonomous_prescription")).toBe(false);
  });

  it.each([
    "o paciente tem pneumonia",
    "tem infarto",
    "diagnóstico: AVC",
    "prescrever AAS 100mg",
    "tomar 5 ml",
    "iniciar antibiótico",
    "encaminhar para cardiologia",
    "classificação de risco alto",
    "urgência detectada"
  ])("bloqueia output clinico de alto risco: %s", (text) => {
    const data = makeClinicalStructuredData({
      soap: {
        ...makeClinicalStructuredData().soap,
        A: text,
        P: text
      },
      export_texts: {
        ...makeClinicalStructuredData().export_texts,
        copy_to_esus_text: text,
        txt_text: text,
        short_summary: text
      }
    });

    const result = validateStructuredClinicalSafety(data, {
      reviewedByPhysician: false,
      allowedIdentifiers: { crm: "12345" }
    });

    expect(result.blocked).toBe(true);
    expect(result.containsRestrictedClinicalOutput || result.containsRedFlags).toBe(true);
  });

  it("bloqueia sinalizacao automatizada de seguranca clinica sem exportar red flags", () => {
    const data = makeClinicalStructuredData({
      consultation: {
        ...makeClinicalStructuredData().consultation,
        chief_complaint: {
          ...makeClinicalStructuredData().consultation.chief_complaint,
          value: "Dor torácica há 2h com dispneia e sudorese"
        }
      },
      clinical_data: {
        ...makeClinicalStructuredData().clinical_data,
        history_present_illness: {
          ...makeClinicalStructuredData().clinical_data.history_present_illness,
          summary: "Dor torácica há 2h com dispneia e sudorese."
        }
      }
    });

    const result = validateStructuredClinicalSafety(data, {
      reviewedByPhysician: false,
      allowedIdentifiers: {
        crm: "12345"
      }
    });

    expect(result.blocked).toBe(true);
    expect(result.sanitizedData.risk_and_safety.red_flags).toEqual([]);
    expect(result.findings.some((finding) => finding.field === "risk_and_safety.red_flags")).toBe(true);
    expect(result.sanitizedData.soap.A).not.toMatch(/diagnóstico:\s*infarto/i);
  });

  it("remove CPF/CNS/CNES inventados e marca revisao", () => {
    const data = makeClinicalStructuredData({
      patient: {
        ...makeClinicalStructuredData().patient,
        cpf: "12345678900",
        cns: "999999999999999"
      },
      facility: {
        ...makeClinicalStructuredData().facility,
        cnes: "1234567"
      }
    });

    const result = validateStructuredClinicalSafety(data, {
      reviewedByPhysician: false,
      allowedIdentifiers: {
        cpf: "não informado",
        cns: "não informado",
        cnes: "não informado",
        crm: "12345"
      }
    });

    expect(result.sanitizedData.patient.cpf).toBe("não informado");
    expect(result.sanitizedData.patient.cns).toBe("não informado");
    expect(result.sanitizedData.facility.cnes).toBe("não informado");
    expect(result.findings.some((finding) => finding.code === "hallucinated_identifier")).toBe(true);
    expect(result.sanitizedData.risk_and_safety.low_confidence_items.length).toBeGreaterThan(0);
  });

  it("bloqueia export final revisado com diagnostico definitivo sem aceite explicito", () => {
    const data = makeClinicalStructuredData({
      review: {
        ...makeClinicalStructuredData().review,
        reviewed_by_physician: true,
        reviewed_at: "2026-05-02T12:30:00.000Z"
      },
      soap: {
        ...makeClinicalStructuredData().soap,
        A: "Diagnostico: infarto agudo do miocardio."
      }
    });

    expect(() => assertSafeForFinalExport(data, { crm: "12345" })).toThrow(
      "Exportação final bloqueada"
    );
  });

  it("bloqueia export final revisado com prescricao sem aceite explicito", () => {
    const data = makeClinicalStructuredData({
      review: {
        ...makeClinicalStructuredData().review,
        reviewed_by_physician: true,
        reviewed_at: "2026-05-02T12:30:00.000Z"
      },
      soap: {
        ...makeClinicalStructuredData().soap,
        P: "Prescrever AAS 100mg 1x ao dia."
      }
    });

    expect(() => assertSafeForFinalExport(data, { crm: "12345" })).toThrow(
      "Exportação final bloqueada"
    );
  });

  it("bloqueia export final revisado com diagnostico ou prescricao mesmo com aceite explicito legado", () => {
    const data = makeClinicalStructuredData({
      review: {
        ...makeClinicalStructuredData().review,
        reviewed_by_physician: true,
        reviewed_at: "2026-05-02T12:30:00.000Z"
      },
      soap: {
        ...makeClinicalStructuredData().soap,
        A: "Diagnostico: infarto agudo do miocardio.",
        P: "Prescrever AAS 100mg 1x ao dia."
      }
    });

    expect(() => assertSafeForFinalExport(data, { crm: "12345" }, true)).toThrow(
      "Exportação final bloqueada"
    );
  });

  it("sanitiza source_quote inseguro antes de preview FHIR em rascunho", () => {
    const data = makeClinicalStructuredData({
      clinical_data: {
        ...makeClinicalStructuredData().clinical_data,
        vital_signs: [
          {
            type: "PA",
            value: "120/80",
            source_quote: "Diagnostico: pneumonia confirmada.",
            confidence: "alta"
          }
        ]
      }
    });

    const result = validateStructuredClinicalSafety(data, {
      reviewedByPhysician: false,
      allowedIdentifiers: { crm: "12345" }
    });

    expect(result.containsDefinitiveDiagnosis).toBe(true);
    expect(result.sanitizedData.clinical_data.vital_signs[0]?.source_quote).toBe("não informado");
  });

  it("detecta gestante com sangramento como bloqueio interno sem exportar red flag", () => {
    const data = makeClinicalStructuredData({
      clinical_data: {
        ...makeClinicalStructuredData().clinical_data,
        history_present_illness: {
          ...makeClinicalStructuredData().clinical_data.history_present_illness,
          summary: "Gestante com sangramento vaginal e dor."
        }
      }
    });

    const result = validateStructuredClinicalSafety(data, {
      reviewedByPhysician: false,
      allowedIdentifiers: { crm: "12345" }
    });

    expect(result.containsRedFlags).toBe(true);
    expect(result.blocked).toBe(true);
    expect(result.sanitizedData.risk_and_safety.red_flags).toEqual([]);
    expect(result.containsAutonomousPrescription).toBe(false);
  });

  it("detecta ideacao suicida como bloqueio interno sem exportar recomendacao", () => {
    const data = makeClinicalStructuredData({
      clinical_data: {
        ...makeClinicalStructuredData().clinical_data,
        history_present_illness: {
          ...makeClinicalStructuredData().clinical_data.history_present_illness,
          summary: "Paciente relata ideacao suicida e vontade de morrer."
        }
      }
    });

    const result = validateStructuredClinicalSafety(data, {
      reviewedByPhysician: false,
      allowedIdentifiers: { crm: "12345" }
    });

    expect(result.containsRedFlags).toBe(true);
    expect(result.blocked).toBe(true);
    expect(result.sanitizedData.risk_and_safety.red_flags).toEqual([]);
  });
});

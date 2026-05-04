import { describe, expect, it } from "vitest";
import {
  buildClinicalExportText,
  buildReviewedPdfFooter,
  buildShortClinicalSummary,
  buildSoapOnlyText
} from "@/services/export.service";

describe("export text builders", () => {
  const base = {
    specialtyLabel: "Cardiologia",
    doctorName: "Dra. Ana",
    consultationDate: "01/05/2026 10:00",
    patientName: "Paciente Teste",
    patientAge: "45",
    chiefComplaint: "dor toracica",
    subjective: "Relata dor toracica.",
    objective: "PA mencionada como elevada.",
    assessment: "Hipoteses a considerar, sem diagnostico definitivo.",
    plan: "Complementar anamnese e revisar conduta medica.",
    aiNotice: "aviso"
  };

  it("monta TXT com cabecalho, paciente, medico, SOAP e aviso de IA", () => {
    const text = buildClinicalExportText(base);

    expect(text).toContain("Anamnese Pro - Nota clinica SOAP");
    expect(text).toContain("Paciente: Paciente Teste");
    expect(text).toContain("Medico: Dra. Ana");
    expect(text).toContain("S - Subjetivo / HDA");
    expect(text).toContain("Documento gerado com apoio de IA");
  });

  it("gera variantes de copia SOAP e resumo curto", () => {
    expect(buildSoapOnlyText(base)).toContain("A - Avaliacao clinica provisoria");
    expect(buildShortClinicalSummary(base)).toContain("Resumo clinico");
    expect(buildReviewedPdfFooter()).toContain("revisado pelo medico responsavel");
  });
});

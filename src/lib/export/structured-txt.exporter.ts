import type { ClinicalStructuredData } from "@/lib/clinical-structured/schemas/clinical-structured.schema";
import { buildEsusCopyTextExport } from "@/lib/export/esus-copy-text.exporter";

function section(title: string, body: string | string[]) {
  const content = Array.isArray(body) ? body.join("\n") : body;
  return [`${title}:`, content || "não informado"].join("\n");
}

function list(items: string[]) {
  return items.length ? items.map((item) => `- ${item}`).join("\n") : "não informado";
}

export function buildStructuredTxtExport(structuredData: ClinicalStructuredData) {
  const reviewed = structuredData.review.reviewed_by_physician;
  const reviewStatus = reviewed ? "Revisado pelo profissional" : "Rascunho com revisão obrigatória";

  return [
    "ANAMNESE PRO — EXPORTAÇÃO CLÍNICA ESTRUTURADA",
    reviewed
      ? "EXPORTACAO FINAL REVISADA PELO PROFISSIONAL"
      : "RASCUNHO GERADO POR IA — REVISÃO MÉDICA OBRIGATÓRIA",
    `Schema: ${structuredData.schema_version}`,
    `Status de revisão: ${reviewStatus}`,
    "",
    section("PACIENTE", [
      `Nome: ${structuredData.patient.name}`,
      `Idade: ${structuredData.patient.age ?? "não informado"}`,
      `Sexo: ${structuredData.patient.sex}`,
      `CPF: ${structuredData.patient.cpf}`,
      `CNS: ${structuredData.patient.cns}`
    ]),
    "",
    section("PROFISSIONAL", [
      `Nome: ${structuredData.professional.name}`,
      `Conselho: ${structuredData.professional.council}`,
      `Número: ${structuredData.professional.council_number}`,
      `Especialidade: ${structuredData.professional.specialty}`
    ]),
    "",
    section("UNIDADE", [
      `Nome: ${structuredData.facility.name}`,
      `CNES: ${structuredData.facility.cnes}`,
      `Município: ${structuredData.facility.municipality}`,
      `UF: ${structuredData.facility.state}`
    ]),
    "",
    section("CONSULTA", [
      `ID: ${structuredData.consultation.consultation_id}`,
      `Data: ${structuredData.consultation.date}`,
      `Tipo: ${structuredData.consultation.type}`,
      `Local: ${structuredData.consultation.setting}`,
      `Queixa principal: ${structuredData.consultation.chief_complaint.value}`
    ]),
    "",
    section("TEXTO PARA CÓPIA MANUAL NO e-SUS/PEC", buildEsusCopyTextExport(structuredData)),
    "",
    section("SOAP", [
      `S: ${structuredData.soap.S}`,
      `O: ${structuredData.soap.O}`,
      `A: ${structuredData.soap.A}`,
      `P: ${structuredData.soap.P}`
    ]),
    "",
    section(
      "LACUNAS",
      list(
        structuredData.risk_and_safety.missing_data.map(
          (item) => `${item.priority}: ${item.field} — ${item.suggested_question}`
        )
      )
    ),
    "",
    section(
      "SINAIS DE ALERTA",
      list(
        structuredData.risk_and_safety.red_flags.map(
          (flag) => `${flag.priority}: ${flag.description} — ${flag.recommendation}`
        )
      )
    ),
    "",
    section("AVISO IA", structuredData.review.clinical_responsibility_notice),
    "A ferramenta não substitui o e-SUS APS e não envia dados automaticamente ao e-SUS neste nível."
  ].join("\n");
}

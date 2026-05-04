import type { ClinicalStructuredData } from "@/lib/clinical-structured/schemas/clinical-structured.schema";

export async function buildStructuredPdfExport(structuredData: ClinicalStructuredData) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 44;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const maxWidth = pageWidth - margin * 2;
  let y = margin;

  function addPageIfNeeded(nextHeight = 18) {
    if (y + nextHeight > pageHeight - margin - 28) {
      doc.addPage();
      y = margin;
    }
  }

  function text(value: string, options: { size?: number; gap?: number; title?: boolean } = {}) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(options.size ?? 10);
    doc.setTextColor(options.title ? 5 : 22, options.title ? 90 : 35, options.title ? 85 : 38);
    const lines = doc.splitTextToSize(value || "não informado", maxWidth) as string[];

    lines.forEach((line) => {
      addPageIfNeeded(16);
      doc.text(line, margin, y);
      y += options.size && options.size > 12 ? 18 : 14;
    });

    y += options.gap ?? 6;
  }

  function section(title: string, value: string) {
    addPageIfNeeded(38);
    doc.setDrawColor(30, 112, 103);
    doc.setLineWidth(1);
    doc.line(margin, y, pageWidth - margin, y);
    y += 18;
    text(title, { size: 12, gap: 4, title: true });
    text(value || "não informado", { size: 10, gap: 10 });
  }

  const reviewed = structuredData.review.reviewed_by_physician;
  const statusLine = reviewed
    ? "Documento revisado pelo profissional."
    : "RASCUNHO GERADO POR IA — REVISÃO MÉDICA OBRIGATÓRIA";

  text("Anamnese Pro", { size: 16, gap: 2, title: true });
  text("Exportação clínica estruturada — Nível 2", { size: 10, gap: 10 });
  text(statusLine, { size: 11, gap: 10, title: !reviewed });
  text(`Paciente: ${structuredData.patient.name}`);
  text(`Profissional: ${structuredData.professional.name}`);
  text(`Data: ${structuredData.consultation.date}`);
  text(`Especialidade: ${structuredData.consultation.specialty}`);
  text(`Queixa principal: ${structuredData.consultation.chief_complaint.value}`, { gap: 12 });

  section("Texto para cópia manual no e-SUS/PEC", structuredData.export_texts.copy_to_esus_text);
  section("S - Subjetivo / HDA", structuredData.soap.S);
  section("O - Objetivo", structuredData.soap.O);
  section("A - Avaliação clínica provisória", structuredData.soap.A);
  section("P - Plano sugerido para revisão", structuredData.soap.P);
  section(
    "Lacunas importantes",
    structuredData.risk_and_safety.missing_data
      .map((item) => `${item.priority}: ${item.field} — ${item.suggested_question}`)
      .join("\n")
  );
  section(
    "Sinais de alerta",
    structuredData.risk_and_safety.red_flags
      .map((item) => `${item.priority}: ${item.description} — ${item.recommendation}`)
      .join("\n")
  );

  const footer =
    "Documento gerado com apoio de IA, sujeito à revisão obrigatória. Não substitui e-SUS APS, julgamento clínico, diagnóstico ou conduta.";
  const pages = doc.getNumberOfPages();

  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(85, 98, 95);
    if (!reviewed) {
      doc.setTextColor(130, 23, 15);
      doc.text("RASCUNHO GERADO POR IA — REVISÃO MÉDICA OBRIGATÓRIA", margin, 24);
      doc.setTextColor(85, 98, 95);
    }
    doc.text(footer, margin, pageHeight - 28);
    doc.text(`Página ${page}/${pages}`, pageWidth - margin - 54, pageHeight - 28);
  }

  return doc.output("arraybuffer");
}

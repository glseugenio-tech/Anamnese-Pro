import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function source(path: string) {
  return readFileSync(join(process.cwd(), path), "utf8");
}

describe("legacy pipeline display hardening", () => {
  it("desativa a pagina legada de pipeline sem buscar payload clinico antigo", () => {
    const page = source("src/app/consultations/[id]/pipeline/page.tsx");

    expect(page).toContain("LEGACY PIPELINE DISABLED IN DOCUMENTATION PILOT MODE");
    expect(page).toContain("Pipeline legado desativado");
    expect(page).not.toContain("clinicalPipelineRun");
    expect(page).not.toContain("transcriptRaw");
    expect(page).not.toContain("transcriptClean");
    expect(page).not.toContain("clinicalEntities");
    expect(page).not.toContain("soapNote");
    expect(page).not.toContain("source_quote");
    expect(page).not.toContain("red_flags");
    expect(page).not.toContain("JsonBlock");
    expect(page).not.toContain("TextBlock");
  });

  it("pagina principal da consulta nao carrega nem renderiza pipeline legado", () => {
    const page = source("src/app/consultations/[id]/page.tsx");

    expect(page).not.toContain("clinicalPipelineRun");
    expect(page).not.toContain("parseEncryptedJson");
    expect(page).not.toContain("pipeline-json");
    expect(page).not.toContain("ClinicalNoteEditor");
    expect(page).not.toContain("ConsultationWorkspace");
    expect(page).not.toContain("MissingDataChecklist");
    expect(page).not.toContain("RedFlagAlert");
    expect(page).toContain("StructuredDataPanel");
  });

  it("dashboard e lista de consultas nao consultam pipeline legado", () => {
    const dashboard = source("src/app/dashboard/page.tsx");
    const consultations = source("src/app/consultations/page.tsx");

    for (const content of [dashboard, consultations]) {
      expect(content).not.toContain("clinicalPipelineRun");
      expect(content).not.toContain("clinicalEntities");
      expect(content).not.toContain("red_flags");
      expect(content).not.toContain("decryptText");
      expect(content).not.toContain("parseEncryptedJson");
    }
  });

  it("workspace ativo nao monta editor legado nem caminho de pipeline", () => {
    const workspace = source("src/components/ConsultationWorkspace.tsx");

    expect(workspace).not.toContain("ClinicalNoteEditor");
    expect(workspace).not.toContain("/pipeline");
    expect(workspace).not.toContain("generateClinicalNote");
    expect(workspace).not.toContain("/api/generate-note");
    expect(workspace).not.toContain("Gerar SOAP");
    expect(workspace).not.toContain("Avaliacao clinica provisoria");
    expect(workspace).not.toContain("Avaliação clínica provisória");
    expect(workspace).not.toContain("Plano sugerido");
    expect(workspace).not.toContain("red_flags");
    expect(workspace).not.toContain("priority");
    expect(workspace).not.toContain("prioridade");
    expect(workspace).not.toContain("source_quote");
  });

  it("editor legado permanece marcado como desativado", () => {
    const editor = source("src/components/ClinicalNoteEditor.tsx");

    expect(editor).toContain("LEGACY - disabled in documentation pilot mode");
    expect(editor).toContain("Editor documental legado desativado");
    expect(editor).not.toContain("Avaliação clínica provisória");
    expect(editor).not.toContain("Plano sugerido");
    expect(editor).not.toContain("Nota SOAP");
  });

  it("documentos historicos apontam para o escopo vigente do piloto", () => {
    const files = [
      "docs/BRIEFING_ANALITICO_CHATGPT_2026-05-02.md",
      "docs/contexto-continuidade-2026-05-02.md",
      "docs/transcricao-conversa-2026-04-30.md"
    ];

    for (const file of files) {
      const content = source(file);
      expect(content.startsWith("> ARQUIVO HISTORICO - NAO USAR COMO ESCOPO DO PILOTO.")).toBe(true);
      expect(content).toContain("docs/PILOTO_DOCUMENTAL_CONTROLADO.md");
      expect(content).toContain("docs/PILOT_RUNBOOK.md");
    }
  });
});

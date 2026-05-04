import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

function source(path: string) {
  return readFileSync(join(root, path), "utf8");
}

function filesUnder(path: string): string[] {
  const absolute = join(root, path);

  return readdirSync(absolute).flatMap((entry) => {
    const child = join(path, entry);
    const childAbsolute = join(root, child);

    if (statSync(childAbsolute).isDirectory()) {
      return filesUnder(child);
    }

    return childAbsolute.endsWith(".ts") || childAbsolute.endsWith(".tsx") ? [child] : [];
  });
}

describe("hardening do piloto documental contra bypass legado", () => {
  it("generate-note nao importa nem chama o gerador legado de IA", () => {
    const route = source("src/app/api/generate-note/route.ts");

    expect(route).toContain("legacy_generation_disabled");
    expect(route).not.toContain("@/services/ai.service");
    expect(route).not.toContain("generateStructuredClinicalNote");
  });

  it("rotas ativas nao importam prompts legados de IA", () => {
    const apiSources = filesUnder("src/app/api")
      .map((file) => source(file))
      .join("\n");

    expect(apiSources).not.toContain("@/lib/clinical-ai-prompts");
    expect(apiSources).not.toContain("runClinicalAiPipeline");
  });

  it("GET de consulta nao usa contexto legado de exportacao", () => {
    const route = source("src/app/api/consultations/[id]/route.ts");

    expect(route).not.toContain("loadConsultationExportContext");
    expect(route).not.toContain("jsonResponsePayload");
    expect(route).toContain("structuredData");
  });

  it("servicos legados estao marcados como desativados no piloto documental", () => {
    expect(source("src/lib/clinical-ai-prompts.ts")).toContain(
      "LEGACY — disabled in documentation pilot mode"
    );
    expect(source("src/lib/clinical-note.ts")).toContain(
      "LEGACY — disabled in documentation pilot mode"
    );
    expect(source("src/services/ai.service.ts")).toContain(
      "LEGACY — disabled in documentation pilot mode"
    );
    expect(source("src/services/ai.service.ts")).toContain("isPilotMode()");
  });

  it("README nao libera diagnostico, prescricao, red flags ou aceite para output decisional", () => {
    const readme = source("README.md");

    expect(readme).toContain("A rota legada `/api/generate-note` está desativada");
    expect(readme).not.toContain("hipóteses a considerar");
    expect(readme).not.toContain("physicianClinicalResponsibilityAccepted=true");
    expect(readme).not.toContain("destaca red flags");
    expect(readme).not.toContain("só é permitida com");
  });
});

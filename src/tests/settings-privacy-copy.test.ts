import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = () =>
  readFileSync(join(process.cwd(), "src/app/settings/privacy/page.tsx"), "utf8");

describe("settings privacy copy", () => {
  it("nao contem texto permissivo sobre planos, hipoteses ou condutas", () => {
    const source = page();

    expect(source).not.toContain("Planos e hipóteses são rascunhos");
    expect(source).not.toContain("hipóteses são rascunhos");
    expect(source).not.toContain("planos são rascunhos");
    expect(source).not.toContain("diagnóstico como hipótese");
    expect(source).not.toContain("plano sugerido");
    expect(source).not.toContain("conduta sugerida");
  });

  it("declara proibicoes explicitas do piloto documental", () => {
    const source = page();

    expect(source).toContain("não realiza diagnóstico");
    expect(source).toContain("não realiza hipótese diagnóstica");
    expect(source).toContain("não realiza prescrição");
    expect(source).toContain("não realiza triagem");
    expect(source).toContain("não realiza classificação de risco");
    expect(source).toContain("não gera red flags");
    expect(source).toContain("não recomenda");
    expect(source).toContain("exame");
    expect(source).toContain("não realiza encaminhamento");
  });
});

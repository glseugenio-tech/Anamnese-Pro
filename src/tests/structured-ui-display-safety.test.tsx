// @vitest-environment jsdom

import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StructuredDataPanel } from "@/components/structured/StructuredDataPanel";
import { ClinicalStructuredViewer } from "@/components/structured/ClinicalStructuredViewer";
import { EsusCopyBox } from "@/components/structured/EsusCopyBox";
import { makeClinicalStructuredData } from "@/tests/fixtures/clinical-structured";

const dangerousAssessment = "Diagnóstico: infarto";
const dangerousPlan = "Prescrever AAS 100mg";

function unsafeData() {
  return makeClinicalStructuredData({
    soap: {
      ...makeClinicalStructuredData().soap,
      A: dangerousAssessment,
      P: dangerousPlan
    },
    consultation: {
      ...makeClinicalStructuredData().consultation,
      chief_complaint: {
        ...makeClinicalStructuredData().consultation.chief_complaint,
        source_quote: "source_quote com texto clinico inseguro"
      }
    },
    export_texts: {
      ...makeClinicalStructuredData().export_texts,
      copy_to_esus_text: dangerousPlan,
      txt_text: dangerousPlan,
      short_summary: dangerousAssessment
    }
  });
}

function safeData() {
  return makeClinicalStructuredData({
    export_texts: {
      ...makeClinicalStructuredData().export_texts,
      copy_to_esus_text: "QUEIXA PRINCIPAL:\nnao informado"
    }
  });
}

function blockedSafetyCheck() {
  return {
    safe: false,
    blocked: true,
    severity: "critical",
    findings: [
      {
        type: "autonomous_diagnosis",
        severity: "critical",
        message: "Mensagem generica",
        field: "documentacao"
      }
    ],
    requiredActions: ["Regenerar documentacao em modo estritamente documental."],
    allowedForFinalExport: false
  };
}

function safeSafetyCheck() {
  return {
    safe: true,
    blocked: false,
    severity: "low",
    findings: [],
    requiredActions: [],
    allowedForFinalExport: false
  };
}

function structuredDataPayload(options: {
  safeToDisplay: boolean;
  data: ReturnType<typeof makeClinicalStructuredData> | null;
  safetyCheck: ReturnType<typeof blockedSafetyCheck>;
}) {
  return {
    structuredData: {
      id: "structured-display-test",
      consultationId: "consultation-display-test",
      validationStatus: options.safeToDisplay ? "NEEDS_REVIEW" : "INVALID",
      reviewStatus: "PHYSICIAN_REVIEW_REQUIRED",
      schemaVersion: "clinical_structured_v1",
      generatedAt: "2026-05-04T12:00:00.000Z",
      reviewedAt: null,
      updatedAt: "2026-05-04T12:00:00.000Z",
      safeToDisplay: options.safeToDisplay,
      safetyCheck: options.safetyCheck,
      data: options.data
    }
  };
}

function mockFetchPayload(payload: unknown) {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => payload
  }));
}

describe("structured UI display safety", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("nao renderiza conteudo perigoso quando safety-check bloqueia", async () => {
    mockFetchPayload(structuredDataPayload({
      safeToDisplay: false,
      data: unsafeData(),
      safetyCheck: blockedSafetyCheck()
    }));

    render(<StructuredDataPanel consultationId="consultation-display-test" />);

    await screen.findByText(/bloqueada pelo modo documental/i);

    expect(screen.queryByText(dangerousAssessment)).toBeNull();
    expect(screen.queryByText(dangerousPlan)).toBeNull();
    expect(document.body.textContent).not.toContain("copy_to_esus_text");
    expect(document.body.textContent).not.toContain("source_quote");
  });

  it("nao monta viewer, box e acoes quando bloqueado", async () => {
    mockFetchPayload(structuredDataPayload({
      safeToDisplay: false,
      data: unsafeData(),
      safetyCheck: blockedSafetyCheck()
    }));

    render(<StructuredDataPanel consultationId="consultation-display-test" />);

    await screen.findByText(/bloqueada pelo modo documental/i);

    expect(screen.queryByText("Texto para e-SUS/PEC")).toBeNull();
    expect(screen.queryByRole("button", { name: /copiar/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /^txt$/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /marcar dados estruturados/i })).toBeNull();
    expect(screen.queryByText("SOAP")).toBeNull();
  });

  it("componentes filhos nao exibem payload quando safeToDisplay e falso", () => {
    render(
      <>
        <ClinicalStructuredViewer safeToDisplay={false} data={unsafeData()} />
        <EsusCopyBox safeToDisplay={false} text={dangerousPlan} onCopy={() => undefined} />
      </>
    );

    expect(screen.queryByText(dangerousAssessment)).toBeNull();
    expect(screen.queryByText(dangerousPlan)).toBeNull();
    expect(screen.queryByText("Texto para e-SUS/PEC")).toBeNull();
    expect(screen.queryByRole("button", { name: /copiar/i })).toBeNull();
  });

  it("renderiza viewer e box quando display e seguro", async () => {
    mockFetchPayload(structuredDataPayload({
      safeToDisplay: true,
      data: safeData(),
      safetyCheck: safeSafetyCheck()
    }));

    render(<StructuredDataPanel consultationId="consultation-display-test" />);

    await waitFor(() => expect(screen.getByText("Texto para e-SUS/PEC")).toBeTruthy());

    expect(screen.getByText("SOAP")).toBeTruthy();
    expect(screen.getByRole("button", { name: /copiar para e-sus/i })).toBeTruthy();
  });
});

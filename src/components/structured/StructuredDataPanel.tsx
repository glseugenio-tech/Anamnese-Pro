"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Sparkles } from "lucide-react";
import type { ClinicalStructuredData } from "@/lib/clinical-structured/schemas/clinical-structured.schema";
import { ClinicalStructuredEditor } from "@/components/structured/ClinicalStructuredEditor";
import { ClinicalStructuredViewer } from "@/components/structured/ClinicalStructuredViewer";
import { EsusCopyBox } from "@/components/structured/EsusCopyBox";
import { ReviewStructuredDataButton } from "@/components/structured/ReviewStructuredDataButton";
import { StructuredExportButtons } from "@/components/structured/StructuredExportButtons";

type StructuredDataRecord = {
  id: string;
  validationStatus: string;
  reviewStatus: string;
  schemaVersion: string;
  generatedAt: string;
  reviewedAt: string | null;
  updatedAt: string;
  data: ClinicalStructuredData;
};

type ApiResponse = {
  structuredData: StructuredDataRecord;
};

type StructuredDataPanelProps = {
  consultationId: string;
};

type SafetyCheckResponse = {
  safe: boolean;
  blocked: boolean;
  severity: string;
  findings: Array<{
    type: string;
    severity: string;
    message: string;
    field: string;
  }>;
  requiredActions: string[];
  allowedForFinalExport: boolean;
};

async function readJsonResponse<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.message || "Nao foi possivel concluir a acao.");
  }
  return payload as T;
}

export function StructuredDataPanel({ consultationId }: StructuredDataPanelProps) {
  const [record, setRecord] = useState<StructuredDataRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<{ title: string; body: string } | null>(null);
  const [safetyCheck, setSafetyCheck] = useState<SafetyCheckResponse | null>(null);

  const reviewed = Boolean(record?.data.review.reviewed_by_physician);
  const statusLabel = useMemo(() => {
    if (!record) return "não gerado";
    if (reviewed) return "revisado";
    if (record.validationStatus === "NEEDS_REVIEW") return "precisa revisão";
    return "gerado";
  }, [record, reviewed]);

  const fetchSafetyCheck = useCallback(async () => {
    const response = await fetch(`/api/consultations/${consultationId}/structured-data/safety-check`);
    if (response.status === 404) return null;
    return readJsonResponse<SafetyCheckResponse>(response);
  }, [consultationId]);

  const refreshSafetyCheck = useCallback(async () => {
    const payload = await fetchSafetyCheck();
    setSafetyCheck(payload);
    return payload;
  }, [fetchSafetyCheck]);

  function safetyBlockedMessage() {
    return "Este conteudo contem saida clinica decisoria gerada por IA. Para manter o modo documental, remova esses trechos ou regenere a documentacao.";
  }

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/consultations/${consultationId}/structured-data`);
        if (response.status === 404) {
          if (active) {
            setRecord(null);
            setSafetyCheck(null);
          }
          return;
        }
        const payload = await readJsonResponse<ApiResponse>(response);
        const safetyPayload = await fetchSafetyCheck();
        if (active) {
          setRecord(payload.structuredData);
          setSafetyCheck(safetyPayload);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Erro ao carregar dados.");
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [consultationId, fetchSafetyCheck]);

  async function generate(regenerate = false) {
    if (regenerate) {
      const confirmed = window.confirm("Regerar substitui a versao estruturada atual. Continuar?");
      if (!confirmed) return;
    }

    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/consultations/${consultationId}/structured-data/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ regenerate })
      });
      const payload = await readJsonResponse<ApiResponse>(response);
      setRecord(payload.structuredData);
      setSafetyCheck(await fetchSafetyCheck());
      setEditing(false);
      setMessage(regenerate ? "Dados estruturados regerados." : "Dados estruturados gerados.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao gerar dados estruturados.");
    } finally {
      setBusy(false);
    }
  }

  async function save(data: ClinicalStructuredData) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/consultations/${consultationId}/structured-data`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data, changeReason: "edicao na interface" })
      });
      const payload = await readJsonResponse<ApiResponse>(response);
      setRecord(payload.structuredData);
      setSafetyCheck(await fetchSafetyCheck());
      setEditing(false);
      setMessage("Dados estruturados salvos.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar dados estruturados.");
    } finally {
      setBusy(false);
    }
  }

  async function submitReview() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const safetyPayload = await refreshSafetyCheck();
      if (safetyPayload?.blocked) {
        setError(safetyBlockedMessage());
        return;
      }

      const response = await fetch(`/api/consultations/${consultationId}/structured-data/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmed: true,
          structuredDataId: record?.id
        })
      });
      const payload = await readJsonResponse<ApiResponse>(response);
      setRecord(payload.structuredData);
      setSafetyCheck(await fetchSafetyCheck());
      setMessage("Dados estruturados marcados como revisados.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao revisar dados estruturados.");
    } finally {
      setBusy(false);
    }
  }

  async function review() {
    await submitReview();
  }

  async function copyText() {
    if (!record) return;
    setError("");
    setMessage("");
    try {
      const safetyPayload = await refreshSafetyCheck();
      if (safetyPayload?.blocked) {
        setError(safetyBlockedMessage());
        return;
      }

      const response = await fetch(`/api/consultations/${consultationId}/export/copy-text`);
      const payload = await readJsonResponse<{ text: string; warning: string }>(response);
      await navigator.clipboard.writeText(payload.text);
      setMessage("Texto copiado para revisão e colagem manual.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nao foi possivel copiar o texto.");
    }
  }

  async function download(path: string, finalExport = false) {
    if (finalExport) {
      setError("");
      const safetyPayload = await refreshSafetyCheck();
      if (safetyPayload?.blocked) {
        setError(safetyBlockedMessage());
        return;
      }
    }

    window.location.href = path;
  }

  async function openPreview(type: "esus" | "fhir") {
    setError("");
    setMessage("");
    try {
      const safetyPayload = await refreshSafetyCheck();
      if (safetyPayload?.blocked) {
        setError(safetyBlockedMessage());
        return;
      }

      const response = await fetch(
        `/api/consultations/${consultationId}/${type === "esus" ? "esus-preview" : "fhir-preview"}`
      );
      const payload = await readJsonResponse<unknown>(response);
      setPreview({
        title: type === "esus" ? "Preview e-SUS/LEDI" : "Preview FHIR",
        body: JSON.stringify(payload, null, 2)
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nao foi possivel gerar o preview.");
    }
  }

  return (
    <section className="structured-data-panel" id="structured-export">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Nível 2</p>
          <h2>Exportação estruturada</h2>
          <p className="muted">
            A ferramenta não substitui o e-SUS APS, não envia dados automaticamente e exige revisão
            profissional antes de uso no prontuário oficial.
          </p>
        </div>
        <span className={`structured-status ${reviewed ? "reviewed" : "draft"}`}>
          {statusLabel}
        </span>
      </div>

      {message ? <p className="alert success">{message}</p> : null}
      {error ? <p className="alert error">{error}</p> : null}
      {record && !reviewed ? (
        <p className="alert warning">
          Rascunho gerado por IA — revisão obrigatória antes de exportação final. TXT, JSON e texto
          copiável saem marcados como rascunho; PDF final fica bloqueado até revisão.
        </p>
      ) : null}
      {safetyCheck?.blocked ? (
        <div className="alert error structured-safety-alert">
          <p>{safetyBlockedMessage()}</p>
          {safetyCheck.findings.length ? (
            <ul>
              {safetyCheck.findings.map((finding) => (
                <li key={`${finding.type}-${finding.field}`}>
                  {finding.message} ({finding.field})
                </li>
              ))}
            </ul>
          ) : null}
          {safetyCheck.requiredActions.length ? (
            <ul>
              {safetyCheck.requiredActions.map((action) => (
                <li key={action}>{action}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {loading ? (
        <div className="loading-skeleton">
          <span />
          <span />
        </div>
      ) : !record ? (
        <div className="structured-empty-state">
          <p>Dados estruturados ainda não gerados para esta consulta.</p>
          <button className="primary-action" disabled={busy} type="button" onClick={() => generate(false)}>
            <Sparkles aria-hidden size={16} />
            {busy ? "Gerando..." : "Gerar dados estruturados"}
          </button>
        </div>
      ) : (
        <>
          <div className="structured-panel-actions">
            <button className="ghost-action" disabled={busy} type="button" onClick={() => generate(true)}>
              <RefreshCw aria-hidden size={16} />
              Regerar
            </button>
            <button className="ghost-action" disabled={busy} type="button" onClick={() => setEditing((value) => !value)}>
              {editing ? "Ver dados" : "Editar dados"}
            </button>
            <ReviewStructuredDataButton disabled={busy} reviewed={reviewed} onReview={review} />
          </div>

          <StructuredExportButtons
            disabled={busy}
            reviewed={reviewed}
            onCopyText={copyText}
            onExportTxt={() => download(`/api/consultations/${consultationId}/export/txt`, reviewed)}
            onExportPdf={() =>
              download(`/api/consultations/${consultationId}/export/pdf${reviewed ? "" : "?draft=true"}`, reviewed)
            }
            onExportJson={() => download(`/api/consultations/${consultationId}/export/json`, reviewed)}
            onEsusPreview={() => openPreview("esus")}
            onFhirPreview={() => openPreview("fhir")}
          />

          <EsusCopyBox text={record.data.export_texts.copy_to_esus_text} onCopy={copyText} />

          {editing ? (
            <ClinicalStructuredEditor
              data={record.data}
              saving={busy}
              onCancel={() => setEditing(false)}
              onSave={save}
            />
          ) : (
            <ClinicalStructuredViewer data={record.data} />
          )}
        </>
      )}

      {preview ? (
        <div className="modal-backdrop" role="presentation">
          <div className="history-analysis-modal structured-preview-modal" role="dialog" aria-modal="true">
            <div className="history-analysis-header">
              <div>
                <h2>{preview.title}</h2>
                <p className="muted">Preview técnico sem envio real a sistemas externos.</p>
              </div>
              <button className="ghost-action" type="button" onClick={() => setPreview(null)}>
                Fechar
              </button>
            </div>
            <pre className="pipeline-json">{preview.body}</pre>
          </div>
        </div>
      ) : null}

    </section>
  );
}

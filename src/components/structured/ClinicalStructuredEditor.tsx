"use client";

import { useEffect, useState } from "react";
import type { ClinicalStructuredData } from "@/lib/clinical-structured/schemas/clinical-structured.schema";

type ClinicalStructuredEditorProps = {
  data: ClinicalStructuredData;
  saving?: boolean;
  onCancel: () => void;
  onSave: (data: ClinicalStructuredData) => void;
};

function stringify(data: ClinicalStructuredData) {
  return JSON.stringify(data, null, 2);
}

export function ClinicalStructuredEditor({
  data,
  saving,
  onCancel,
  onSave
}: ClinicalStructuredEditorProps) {
  const [draft, setDraft] = useState(data);
  const [jsonText, setJsonText] = useState(stringify(data));
  const [error, setError] = useState("");

  useEffect(() => {
    setDraft(data);
    setJsonText(stringify(data));
  }, [data]);

  function update(next: ClinicalStructuredData) {
    setDraft(next);
    setJsonText(stringify(next));
  }

  function submit() {
    try {
      const parsed = JSON.parse(jsonText) as ClinicalStructuredData;
      setError("");
      onSave(parsed);
    } catch {
      setError("JSON invalido. Revise antes de salvar.");
    }
  }

  return (
    <div className="clinical-structured-editor">
      {error ? <p className="alert error">{error}</p> : null}
      <div className="structured-editor-grid">
        <label>
          <span>Queixa principal</span>
          <textarea
            value={draft.consultation.chief_complaint.value}
            onChange={(event) =>
              update({
                ...draft,
                consultation: {
                  ...draft.consultation,
                  chief_complaint: {
                    ...draft.consultation.chief_complaint,
                    value: event.target.value || "não informado",
                    needs_review: true
                  }
                }
              })
            }
          />
        </label>
        <label>
          <span>HDA</span>
          <textarea
            value={draft.clinical_data.history_present_illness.summary}
            onChange={(event) =>
              update({
                ...draft,
                clinical_data: {
                  ...draft.clinical_data,
                  history_present_illness: {
                    ...draft.clinical_data.history_present_illness,
                    summary: event.target.value || "não informado"
                  }
                }
              })
            }
          />
        </label>
        <label>
          <span>S: Subjetivo</span>
          <textarea
            value={draft.soap.S}
            onChange={(event) => update({ ...draft, soap: { ...draft.soap, S: event.target.value || "não informado" } })}
          />
        </label>
        <label>
          <span>O: Objetivo</span>
          <textarea
            value={draft.soap.O}
            onChange={(event) => update({ ...draft, soap: { ...draft.soap, O: event.target.value || "não informado" } })}
          />
        </label>
        <label>
          <span>A: Avaliação provisória</span>
          <textarea
            value={draft.soap.A}
            onChange={(event) => update({ ...draft, soap: { ...draft.soap, A: event.target.value || "não informado" } })}
          />
        </label>
        <label>
          <span>P: Plano para revisão</span>
          <textarea
            value={draft.soap.P}
            onChange={(event) => update({ ...draft, soap: { ...draft.soap, P: event.target.value || "não informado" } })}
          />
        </label>
      </div>
      <label>
        <span>JSON estruturado completo</span>
        <textarea
          className="structured-json-editor"
          value={jsonText}
          onChange={(event) => setJsonText(event.target.value)}
        />
      </label>
      <div className="structured-panel-actions">
        <button className="ghost-action" disabled={saving} type="button" onClick={onCancel}>
          Cancelar
        </button>
        <button className="primary-action" disabled={saving} type="button" onClick={submit}>
          {saving ? "Salvando..." : "Salvar dados estruturados"}
        </button>
      </div>
    </div>
  );
}

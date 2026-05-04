"use client";

import { ClipboardCopy, Download, FileJson, FileText, FileType, Network } from "lucide-react";

type StructuredExportButtonsProps = {
  disabled?: boolean;
  blockedBySafetyGuard?: boolean;
  reviewed: boolean;
  onCopyText: () => void;
  onExportTxt: () => void;
  onExportPdf: () => void;
  onExportJson: () => void;
  onEsusPreview: () => void;
  onFhirPreview: () => void;
};

export function StructuredExportButtons({
  disabled,
  blockedBySafetyGuard,
  reviewed,
  onCopyText,
  onExportTxt,
  onExportPdf,
  onExportJson,
  onEsusPreview,
  onFhirPreview
}: StructuredExportButtonsProps) {
  if (blockedBySafetyGuard) {
    return <p className="alert error">Exportacoes bloqueadas pelo modo documental seguro.</p>;
  }

  return (
    <div className="structured-export-actions">
      <button className="ghost-action" disabled={disabled} type="button" onClick={onCopyText}>
        <ClipboardCopy aria-hidden size={16} />
        Copiar texto
      </button>
      <button className="ghost-action" disabled={disabled} type="button" onClick={onExportTxt}>
        <FileText aria-hidden size={16} />
        TXT
      </button>
      <button className="ghost-action" disabled={disabled} type="button" onClick={onExportPdf}>
        <Download aria-hidden size={16} />
        PDF{reviewed ? "" : " rascunho"}
      </button>
      <button className="ghost-action" disabled={disabled} type="button" onClick={onExportJson}>
        <FileJson aria-hidden size={16} />
        JSON
      </button>
      <button className="ghost-action" disabled={disabled} type="button" onClick={onEsusPreview}>
        <FileType aria-hidden size={16} />
        Preview e-SUS
      </button>
      <button className="ghost-action" disabled={disabled} type="button" onClick={onFhirPreview}>
        <Network aria-hidden size={16} />
        Preview FHIR
      </button>
    </div>
  );
}

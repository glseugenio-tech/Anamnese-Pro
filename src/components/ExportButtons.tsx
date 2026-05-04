import { ChevronDown, Copy, Download, FileText } from "lucide-react";

type ExportButtonsProps = {
  disabled: boolean;
  pdfDisabled: boolean;
  jsonDisabled?: boolean;
  onExportTxt: () => void;
  onCopySoap: () => void;
  onCopyFull: () => void;
  onCopySummary: () => void;
  onExportJson: () => void;
  onExportPdf: () => void;
};

export function ExportButtons({
  disabled,
  pdfDisabled,
  jsonDisabled = false,
  onExportTxt,
  onCopySoap,
  onCopyFull,
  onCopySummary,
  onExportJson,
  onExportPdf
}: ExportButtonsProps) {
  const menuDisabled = disabled && pdfDisabled && jsonDisabled;

  return (
    <details className="export-menu">
      <summary
        aria-disabled={menuDisabled}
        className="ghost-action export-menu-trigger"
        onClick={(event) => {
          if (menuDisabled) event.preventDefault();
        }}
      >
        <Download aria-hidden size={17} />
        Exportar
        <ChevronDown aria-hidden size={16} />
      </summary>
      <div className="export-menu-list">
        <button disabled={disabled} type="button" onClick={onExportTxt}>
          <Download aria-hidden size={16} />
          TXT
        </button>
        <button disabled={disabled} type="button" onClick={onCopySoap}>
          <Copy aria-hidden size={16} />
          Copiar SOAP
        </button>
        <button disabled={disabled} type="button" onClick={onCopyFull}>
          <Copy aria-hidden size={16} />
          Copiar completa
        </button>
        <button disabled={disabled} type="button" onClick={onCopySummary}>
          <Copy aria-hidden size={16} />
          Copiar resumo
        </button>
        <button disabled={disabled || jsonDisabled} type="button" onClick={onExportJson}>
          <FileText aria-hidden size={16} />
          JSON
        </button>
        <button disabled={pdfDisabled} type="button" onClick={onExportPdf}>
          <FileText aria-hidden size={16} />
          PDF
        </button>
      </div>
    </details>
  );
}

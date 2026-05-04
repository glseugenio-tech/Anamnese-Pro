"use client";

import { Copy } from "lucide-react";

type EsusCopyBoxProps = {
  text: string;
  onCopy: () => void;
};

export function EsusCopyBox({ text, onCopy }: EsusCopyBoxProps) {
  return (
    <div className="esus-copy-box">
      <div className="section-heading">
        <h3>Texto para e-SUS/PEC</h3>
        <button className="ghost-action" type="button" onClick={onCopy}>
          <Copy aria-hidden size={16} />
          Copiar para e-SUS/PEC
        </button>
      </div>
      <textarea readOnly value={text} />
      <p className="muted">Copie e revise antes de inserir no prontuário oficial.</p>
    </div>
  );
}

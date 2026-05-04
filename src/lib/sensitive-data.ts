const SENSITIVE_METADATA_KEYS = [
  "transcript",
  "transcricao",
  "note",
  "nota",
  "soap",
  "subjective",
  "objective",
  "assessment",
  "plan",
  "clinical",
  "source_quote",
  "sourceQuote",
  "export_texts",
  "copy_to_esus_text",
  "txt_text",
  "short_summary",
  "payload",
  "dataJson",
  "patientName",
  "patientCpf",
  "cpf",
  "email",
  "audio",
  "fileName"
];

function isSensitiveKey(key: string) {
  const normalized = key.toLowerCase();
  return SENSITIVE_METADATA_KEYS.some((sensitiveKey) =>
    normalized.includes(sensitiveKey.toLowerCase())
  );
}

function isClinicalContentKey(key: string) {
  const normalized = key.toLowerCase();
  return [
    "transcript",
    "transcricao",
    "note",
    "nota",
    "soap",
    "subjective",
    "objective",
    "assessment",
    "plan",
    "clinical",
    "source_quote",
    "sourcequote",
    "export_texts",
    "copy_to_esus_text",
    "txt_text",
    "short_summary",
    "payload",
    "datajson"
  ].some((contentKey) => normalized.includes(contentKey));
}

export function maskSensitiveValue(value: unknown) {
  if (typeof value !== "string") {
    return "[masked]";
  }

  if (!value) {
    return "";
  }

  if (value.includes("@")) {
    const [local, domain] = value.split("@");
    return `${local.slice(0, 2)}***@${domain}`;
  }

  const digits = value.replace(/\D/g, "");
  if (digits.length >= 9) {
    return `***${digits.slice(-4)}`;
  }

  return value.length <= 4 ? "***" : `${value.slice(0, 2)}***${value.slice(-2)}`;
}

export function sanitizeAuditMetadata(
  metadata?: Record<string, unknown>
): Record<string, unknown> | undefined {
  if (!metadata) {
    return undefined;
  }

  return Object.fromEntries(
    Object.entries(metadata).map(([key, value]) => {
      if (isSensitiveKey(key)) {
        return [key, isClinicalContentKey(key) ? "[masked]" : maskSensitiveValue(value)];
      }

      if (Array.isArray(value)) {
        return [key, value.map((item) => (typeof item === "object" ? "[masked-object]" : item))];
      }

      if (value && typeof value === "object") {
        return [key, sanitizeAuditMetadata(value as Record<string, unknown>)];
      }

      return [key, value];
    })
  );
}

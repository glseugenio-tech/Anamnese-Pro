import { ZodError } from "zod";

export type PublicApiError = {
  status: number;
  message: string;
};

export function toPublicApiError(
  error: unknown,
  options: {
    fallbackMessage: string;
    defaultStatus?: number;
    invalidPayloadMessage?: string;
    knownMessages?: Array<{
      includes: string;
      status: number;
      message: string;
    }>;
  }
): PublicApiError {
  if (error instanceof ZodError) {
    return {
      status: 400,
      message: options.invalidPayloadMessage ?? "Dados invalidos. Revise os campos enviados."
    };
  }

  const rawMessage = error instanceof Error ? error.message : "";

  for (const knownMessage of options.knownMessages ?? []) {
    if (rawMessage.includes(knownMessage.includes)) {
      return {
        status: knownMessage.status,
        message: knownMessage.message
      };
    }
  }

  return {
    status: options.defaultStatus ?? 500,
    message: options.fallbackMessage
  };
}

export const friendlyErrors = {
  aiNote:
    "Nao foi possivel gerar a nota clinica agora. Revise a transcricao e tente novamente.",
  transcription:
    "Nao foi possivel transcrever o audio agora. Tente novamente ou envie um arquivo menor.",
  export:
    "Nao foi possivel exportar a consulta agora. Tente novamente em alguns instantes.",
  update:
    "Nao foi possivel atualizar a consulta. Revise os campos e tente novamente."
};

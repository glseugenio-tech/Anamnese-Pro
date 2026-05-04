import { describe, expect, it } from "vitest";
import { z } from "zod";
import { friendlyErrors, toPublicApiError } from "@/lib/api-errors";

describe("erros publicos de API", () => {
  it("nao expoe mensagem interna de falha da IA", () => {
    const error = toPublicApiError(new Error("OpenAI stack trace abc"), {
      fallbackMessage: friendlyErrors.aiNote
    });

    expect(error).toEqual({ status: 500, message: friendlyErrors.aiNote });
  });

  it("converte payload invalido para resposta 400 amigavel", () => {
    const schema = z.object({ transcript: z.string().min(1) });
    const result = schema.safeParse({ transcript: "" });
    const error = toPublicApiError(result.success ? null : result.error, {
      fallbackMessage: friendlyErrors.aiNote
    });

    expect(error.status).toBe(400);
    expect(error.message).toContain("Dados invalidos");
  });
});

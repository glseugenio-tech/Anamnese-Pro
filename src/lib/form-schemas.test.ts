import { describe, expect, it } from "vitest";
import { loginFormSchema, privacySettingsFormSchema } from "@/lib/form-schemas";

describe("schemas de formularios", () => {
  it("valida login medico com email profissional e senha", () => {
    const parsed = loginFormSchema.parse({
      email: " medico@example.com ",
      password: "medico123"
    });

    expect(parsed.email).toBe("medico@example.com");
  });

  it("converte retencao numerica recebida de formulario HTML", () => {
    const parsed = privacySettingsFormSchema.parse({
      transcriptRetentionDays: "90",
      audioRetentionDays: "0"
    });

    expect(parsed).toEqual({
      transcriptRetentionDays: 90,
      audioRetentionDays: 0,
      deleteAudioAfterTranscription: true
    });
  });
});

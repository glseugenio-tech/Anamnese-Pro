import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createTranscription: vi.fn()
}));

vi.mock("server-only", () => ({}));

vi.mock("@/lib/openai", () => ({
  getOpenAIClient: () => ({
    audio: {
      transcriptions: {
        create: mocks.createTranscription
      }
    }
  })
}));

vi.mock("@/lib/constants", () => ({
  DEFAULT_TRANSCRIPTION_MODEL: "gpt-4o-mini-transcribe"
}));

import {
  CLINICAL_TRANSCRIPTION_LANGUAGE,
  CLINICAL_TRANSCRIPTION_PROMPT,
  CLINICAL_TRANSCRIPTION_RESPONSE_LANGUAGE,
  transcribeClinicalAudio
} from "@/services/transcription.service";

describe("transcribeClinicalAudio", () => {
  beforeEach(() => {
    mocks.createTranscription.mockReset();
    mocks.createTranscription.mockResolvedValue({ text: "Paciente refere dor." });
  });

  it("forca portugues brasileiro e contexto clinico na transcricao", async () => {
    const audio = new File(["audio"], "consulta.webm", { type: "audio/webm" });

    const result = await transcribeClinicalAudio(audio);

    expect(result.text).toBe("Paciente refere dor.");
    expect(result.language).toBe(CLINICAL_TRANSCRIPTION_RESPONSE_LANGUAGE);
    expect(mocks.createTranscription).toHaveBeenCalledWith(
      expect.objectContaining({
        file: audio,
        model: "gpt-4o-mini-transcribe",
        language: CLINICAL_TRANSCRIPTION_LANGUAGE,
        prompt: CLINICAL_TRANSCRIPTION_PROMPT,
        response_format: "json"
      })
    );
  });
});

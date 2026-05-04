import { describe, expect, it } from "vitest";
import { checkRateLimit } from "@/lib/rate-limit";

describe("rate limit", () => {
  it("bloqueia depois do limite dentro da janela", () => {
    const namespace = `test-${Date.now()}`;
    const options = {
      namespace,
      key: "ip-1",
      limit: 2,
      windowMs: 60_000
    };

    expect(checkRateLimit(options).allowed).toBe(true);
    expect(checkRateLimit(options).allowed).toBe(true);
    expect(checkRateLimit(options).allowed).toBe(false);
  });
});

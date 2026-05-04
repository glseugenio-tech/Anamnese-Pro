import { describe, expect, it } from "vitest";
import {
  normalizeStripeSubscriptionStatus,
  resolvePlanCodeFromPriceId,
  unixSecondsToDate
} from "@/lib/billing/stripe-events";

describe("stripe billing event mapping", () => {
  it("mapeia webhook de assinatura para plano e status persistiveis", () => {
    const planCode = resolvePlanCodeFromPriceId("price_pro_test", {
      pro: "price_pro_test",
      clinic: "price_clinic_test"
    });

    expect(planCode).toBe("PRO");
    expect(normalizeStripeSubscriptionStatus("active")).toBe("ACTIVE");
    expect(unixSecondsToDate(1767225600)?.toISOString()).toBe("2026-01-01T00:00:00.000Z");
  });
});

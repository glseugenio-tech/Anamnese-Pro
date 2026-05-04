import { describe, expect, it } from "vitest";
import { canAccessScopedEntity, hasAcceptedConsent } from "@/lib/access-rules";

describe("regras de permissao e consentimento", () => {
  it("bloqueia medico tentando acessar consulta de outro medico", () => {
    expect(
      canAccessScopedEntity(
        { id: "doctor-1", organizationId: "org-1", role: "DOCTOR" },
        { doctorId: "doctor-2", organizationId: "org-1" }
      )
    ).toBe(false);
  });

  it("permite admin acessar dados somente da propria organizacao", () => {
    expect(
      canAccessScopedEntity(
        { id: "admin-1", organizationId: "org-1", role: "CLINIC_ADMIN" },
        { doctorId: "doctor-2", organizationId: "org-1" }
      )
    ).toBe(true);
    expect(
      canAccessScopedEntity(
        { id: "admin-1", organizationId: "org-1", role: "CLINIC_ADMIN" },
        { doctorId: "doctor-2", organizationId: "org-2" }
      )
    ).toBe(false);
  });

  it("exige consentimento aceito antes de gravacao ou IA", () => {
    expect(hasAcceptedConsent({ consentAccepted: false, patientConsentAccepted: null })).toBe(
      false
    );
    expect(hasAcceptedConsent({ consentAccepted: false, patientConsentAccepted: true })).toBe(
      true
    );
  });
});

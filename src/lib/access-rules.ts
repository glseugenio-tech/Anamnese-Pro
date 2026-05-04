type ScopedUser = {
  id: string;
  organizationId: string;
  role: "DOCTOR" | "CLINIC_ADMIN";
};

type ScopedEntity = {
  doctorId: string;
  organizationId: string;
};

export function canAccessScopedEntity(user: ScopedUser, entity: ScopedEntity) {
  if (user.organizationId !== entity.organizationId) {
    return false;
  }

  if (user.role === "CLINIC_ADMIN") {
    return true;
  }

  return user.id === entity.doctorId;
}

export function hasAcceptedConsent(input: {
  consentAccepted?: boolean | null;
  patientConsentAccepted?: boolean | null;
}) {
  return Boolean(input.consentAccepted || input.patientConsentAccepted);
}

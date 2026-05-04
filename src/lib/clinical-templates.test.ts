import { describe, expect, it } from "vitest";
import {
  clinicalSpecialtyIds,
  clinicalTemplates,
  getComplaintTemplate
} from "@/lib/clinical-templates";

describe("templates clinicos por especialidade", () => {
  it("define os campos obrigatorios para todas as especialidades iniciais", () => {
    expect(clinicalSpecialtyIds).toEqual(
      expect.arrayContaining([
      "clinica_medica",
      "pediatria",
      "ginecologia_obstetricia",
      "ortopedia",
      "cardiologia",
      "psiquiatria",
      "dermatologia",
      "urgencia_emergencia"
      ])
    );
    expect(clinicalSpecialtyIds.length).toBeGreaterThanOrEqual(30);

    for (const specialtyId of clinicalSpecialtyIds) {
      const template = clinicalTemplates[specialtyId];

      expect(template.id).toBe(specialtyId);
      expect(template.specialty).toBeTruthy();
      expect(template.commonChiefComplaints.length).toBeGreaterThan(0);
      expect(template.anamnesisTemplate.length).toBeGreaterThan(0);
      expect(template.requiredFields.length).toBeGreaterThan(0);
      expect(template.suggestedQuestions.length).toBeGreaterThan(0);
      expect(template.redFlags.length).toBeGreaterThan(0);
      expect(template.missingDataChecklist.length).toBeGreaterThan(0);
      expect(template.reviewChecklist.length).toBeGreaterThan(0);
      expect(template.safetyRules).toContain("Toda nota exige revisão médica obrigatória.");
    }
  });

  it("carrega templates por queixa comum nas especialidades solicitadas", () => {
    expect(getComplaintTemplate("cardiologia", "dor no peito")?.complaint).toBe(
      "Dor torácica"
    );
    expect(getComplaintTemplate("urgencia_emergencia", "déficit neurológico")?.id).toBe(
      "urgencia_deficit_neurologico"
    );
    expect(getComplaintTemplate("ginecologia_obstetricia", "sangramento vaginal")?.id).toBe(
      "go_sangramento_vaginal"
    );
    expect(getComplaintTemplate("pediatria", "recusa alimentar")?.id).toBe(
      "ped_recusa_alimentar"
    );
    expect(getComplaintTemplate("psiquiatria", "ideação suicida")?.id).toBe(
      "psiq_ideacao_suicida"
    );
  });

  it("red flags usam linguagem de urgencia e geram perguntas complementares", () => {
    for (const template of Object.values(clinicalTemplates)) {
      for (const redFlag of template.redFlags) {
        expect(redFlag).toContain("avaliar urgência");
      }

      for (const complaint of template.complaintTemplates) {
        expect(complaint.suggestedQuestions.length).toBeGreaterThanOrEqual(
          complaint.redFlags.length
        );

        for (const redFlag of complaint.redFlags) {
          expect(redFlag).toContain("avaliar urgência");
        }
      }
    }
  });
});

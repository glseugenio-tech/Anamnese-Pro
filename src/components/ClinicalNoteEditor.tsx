import { useEffect, useRef } from "react";

type ClinicalNoteEditorProps = {
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  onSubjectiveChange: (value: string) => void;
  onObjectiveChange: (value: string) => void;
  onAssessmentChange: (value: string) => void;
  onPlanChange: (value: string) => void;
};

function resizeTextareaElement(element: HTMLTextAreaElement | null) {
  if (!element) return;

  element.style.height = "auto";
  element.style.height = `${element.scrollHeight}px`;
}

export function ClinicalNoteEditor({
  subjective,
  objective,
  assessment,
  plan,
  onSubjectiveChange,
  onObjectiveChange,
  onAssessmentChange,
  onPlanChange
}: ClinicalNoteEditorProps) {
  const subjectiveRef = useRef<HTMLTextAreaElement | null>(null);
  const objectiveRef = useRef<HTMLTextAreaElement | null>(null);
  const assessmentRef = useRef<HTMLTextAreaElement | null>(null);
  const planRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    resizeTextareaElement(subjectiveRef.current);
  }, [subjective]);

  useEffect(() => {
    resizeTextareaElement(objectiveRef.current);
  }, [objective]);

  useEffect(() => {
    resizeTextareaElement(assessmentRef.current);
  }, [assessment]);

  useEffect(() => {
    resizeTextareaElement(planRef.current);
  }, [plan]);

  return (
    <div className="editor-panel soap-panel">
      <div className="section-heading">
        <h2>Nota SOAP</h2>
        <span className="review-chip">editável</span>
      </div>
      <label>
        <span>S: Subjetivo / HDA</span>
        <textarea
          ref={subjectiveRef}
          value={subjective}
          onChange={(event) => {
            onSubjectiveChange(event.target.value);
            resizeTextareaElement(event.currentTarget);
          }}
        />
      </label>
      <label>
        <span>O: Objetivo</span>
        <textarea
          ref={objectiveRef}
          value={objective}
          onChange={(event) => {
            onObjectiveChange(event.target.value);
            resizeTextareaElement(event.currentTarget);
          }}
        />
      </label>
      <label>
        <span>A: Avaliação clínica provisória</span>
        <textarea
          ref={assessmentRef}
          value={assessment}
          onChange={(event) => {
            onAssessmentChange(event.target.value);
            resizeTextareaElement(event.currentTarget);
          }}
        />
      </label>
      <label>
        <span>P: Plano sugerido para revisão</span>
        <textarea
          ref={planRef}
          value={plan}
          onChange={(event) => {
            onPlanChange(event.target.value);
            resizeTextareaElement(event.currentTarget);
          }}
        />
      </label>
    </div>
  );
}

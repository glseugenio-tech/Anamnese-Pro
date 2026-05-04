"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Mic,
  Pause,
  Play,
  Save,
  ShieldCheck,
  Square,
  Trash2
} from "lucide-react";
import { clinicalSpecialtyIds, clinicalTemplates, type ClinicalSpecialtyId } from "@/lib/clinical-templates";

const AI_REVIEW_NOTICE =
  "Documento gerado com apoio de IA e sujeito a revisao medica obrigatoria. A ferramenta nao substitui julgamento clinico, diagnostico ou conduta medica.";

type RecordingStatus = "idle" | "recording" | "paused" | "processing";

type InitialConsultation = {
  id: string;
  specialty?: string;
  patientName: string;
  patientAge: string;
  patientSex?: string;
  chiefComplaint?: string;
  consentAccepted?: boolean;
  originalTranscript?: string;
  recordingDurationSeconds?: number;
  transcript: string;
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  uncertainties: string[];
  missingInformation: string[];
  suggestedQuestions?: string[];
  missingDataChecklist?: string[];
  aiNotice: string;
  consentAcceptedAt: string;
};

type BillingSummary = {
  plan: {
    code: string;
    name: string;
  };
  usage: {
    monthlyConsultations: number;
    consultationLimit: number | null;
    remainingConsultations: number | null;
    nearLimit: boolean;
    canCreateConsultation: boolean;
  };
  entitlements: {
    txtExport: boolean;
    pdfExport: boolean;
    jsonExport: boolean;
    advancedTemplates: boolean;
    fullHistory: boolean;
    audioUpload: boolean;
  };
};

type ConsultationWorkspaceProps = {
  initialConsultation?: InitialConsultation;
  initialSpecialty?: ClinicalSpecialtyId;
  billing?: BillingSummary;
};

function textToLines(value: string) {
  const lines = value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  return lines.length ? lines : ["nao informado"];
}

function resizeTextareaElement(element: HTMLTextAreaElement | null) {
  if (!element) return;

  element.style.height = "auto";
  element.style.height = `${element.scrollHeight}px`;
}

async function readApiMessage(response: Response) {
  try {
    const data = (await response.json()) as { message?: string };
    return data.message || "Ocorreu uma falha inesperada.";
  } catch {
    return "Ocorreu uma falha inesperada.";
  }
}

export function ConsultationWorkspace({
  billing,
  initialConsultation,
  initialSpecialty: requestedInitialSpecialty
}: ConsultationWorkspaceProps) {
  const router = useRouter();
  const canUseAdvancedTemplates = billing?.entitlements.advancedTemplates ?? true;
  const requestedSpecialty: ClinicalSpecialtyId = clinicalSpecialtyIds.includes(
    (initialConsultation?.specialty ?? requestedInitialSpecialty) as ClinicalSpecialtyId
  )
    ? ((initialConsultation?.specialty ?? requestedInitialSpecialty) as ClinicalSpecialtyId)
    : "clinica_medica";
  const initialSelectedSpecialty: ClinicalSpecialtyId =
    canUseAdvancedTemplates || requestedSpecialty === "clinica_medica"
      ? requestedSpecialty
      : "clinica_medica";
  const initialTemplateSpecialty: ClinicalSpecialtyId = clinicalTemplates[initialSelectedSpecialty]
    ? initialSelectedSpecialty
    : "clinica_medica";
  const [consultationId, setConsultationId] = useState(initialConsultation?.id ?? "");
  const [consentAccepted, setConsentAccepted] = useState(
    Boolean(initialConsultation?.consentAccepted)
  );
  const [consentAcceptedAt, setConsentAcceptedAt] = useState(
    initialConsultation?.consentAcceptedAt ?? ""
  );
  const [consentChecked, setConsentChecked] = useState(Boolean(initialConsultation?.consentAcceptedAt));
  const [consentDeclined, setConsentDeclined] = useState(false);
  const [patientName, setPatientName] = useState(initialConsultation?.patientName ?? "");
  const [patientCpf, setPatientCpf] = useState("");
  const [responsibleName, setResponsibleName] = useState("");
  const [responsibleRelation, setResponsibleRelation] = useState("");
  const [patientAge, setPatientAge] = useState(initialConsultation?.patientAge ?? "");
  const [patientSex, setPatientSex] = useState(initialConsultation?.patientSex ?? "NOT_INFORMED");
  const [chiefComplaint, setChiefComplaint] = useState(initialConsultation?.chiefComplaint ?? "");
  const [selectedSpecialty, setSelectedSpecialty] =
    useState<ClinicalSpecialtyId>(initialTemplateSpecialty);
  const [originalTranscript, setOriginalTranscript] = useState(
    initialConsultation?.originalTranscript ?? ""
  );
  const [transcript, setTranscript] = useState(initialConsultation?.transcript ?? "");
  const [uncertainties] = useState("nao informado");
  const [missingInformation] = useState("nao informado");
  const [recordingStatus, setRecordingStatus] = useState<RecordingStatus>("idle");
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [audioDurationSeconds, setAudioDurationSeconds] = useState(
    initialConsultation?.recordingDurationSeconds ?? 0
  );
  const [isRegisteringConsent, setIsRegisteringConsent] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [error, setError] = useState("");

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const originalTranscriptTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const transcriptTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const recordingStartedAtRef = useRef<number | null>(null);
  const recordingAccumulatedMsRef = useRef(0);
  const lastRecordingDurationSecondsRef = useRef(0);

  const fallbackTemplate = clinicalTemplates.clinica_medica;
  const effectiveSelectedSpecialty: ClinicalSpecialtyId = clinicalTemplates[selectedSpecialty]
    ? selectedSpecialty
    : "clinica_medica";
  const selectedTemplate = clinicalTemplates[effectiveSelectedSpecialty] ?? fallbackTemplate;
  const availableSpecialtyIds = clinicalSpecialtyIds.filter((specialtyId) =>
    Boolean(clinicalTemplates[specialtyId])
  );
  const canPause = recordingStatus === "recording";
  const canFinish = recordingStatus === "recording" || recordingStatus === "paused";
  const isBusy =
    isRegisteringConsent ||
    isTranscribing ||
    isSaving ||
    isDeleting ||
    recordingStatus === "processing";
  const hasConsent = Boolean(consentAccepted && consentAcceptedAt && consultationId);

  const recordingLabel = useMemo(() => {
    if (recordingStatus === "recording") return "Gravando";
    if (recordingStatus === "paused") return "Pausada";
    if (recordingStatus === "processing" || isTranscribing) return "Transcrevendo";
    return hasConsent ? "Pronta" : "Aguardando consentimento";
  }, [hasConsent, isTranscribing, recordingStatus]);

  const durationLabel = useMemo(() => {
    if (!audioDurationSeconds) return "Duracao: nao informada";
    const minutes = Math.floor(audioDurationSeconds / 60);
    const seconds = audioDurationSeconds % 60;
    return `Duracao: ${minutes ? `${minutes}min ` : ""}${seconds}s`;
  }, [audioDurationSeconds]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    resizeTextareaElement(originalTranscriptTextareaRef.current);
  }, [originalTranscript]);

  useEffect(() => {
    resizeTextareaElement(transcriptTextareaRef.current);
  }, [transcript]);

  function resetAlerts() {
    setError("");
    setStatusMessage("");
  }

  function handlePatientNameChange(event: ChangeEvent<HTMLInputElement>) {
    setPatientName(event.target.value);
  }

  function handlePatientCpfChange(event: ChangeEvent<HTMLInputElement>) {
    setPatientCpf(event.target.value);
  }

  function stopStream() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }

  async function logClientAudit(
    action:
      | "RECORDING_STARTED"
      | "RECORDING_FINISHED"
      | "AUDIO_UPLOADED"
      | "AUDIO_DELETED",
    metadata?: Record<string, unknown>,
    requireSuccess = false
  ) {
    const response = await fetch("/api/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        consultationId,
        metadata
      })
    }).catch(() => undefined);

    if (requireSuccess && (!response || !response.ok)) {
      throw new Error(response ? await readApiMessage(response) : "Falha ao validar recurso.");
    }
  }

  async function submitConsent(accepted: boolean) {
    resetAlerts();

    if (accepted && !consentChecked) {
      setError("Confirme o consentimento do paciente antes de registrar.");
      return;
    }

    if (!patientName.trim() && !responsibleName.trim()) {
      setError("Informe o nome do paciente ou do responsavel.");
      return;
    }

    setIsRegisteringConsent(true);

    try {
      const response = await fetch("/api/consultations/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientName,
          patientCpf,
          responsibleName,
          responsibleRelation,
          patientAge,
          patientSex,
          chiefComplaint,
          specialty: effectiveSelectedSpecialty,
          accepted
        })
      });

      if (!response.ok) {
        throw new Error(await readApiMessage(response));
      }

      const data = (await response.json()) as {
        consultation: { id: string; consentAccepted: boolean; consentAcceptedAt: string } | null;
        consentDeclined?: boolean;
      };

      if (data.consentDeclined || !data.consultation) {
        setConsultationId("");
        setConsentAccepted(false);
        setConsentAcceptedAt("");
        setConsentDeclined(true);
        setStatusMessage(
          "Consentimento recusado. Gravacao, upload e transcricao permanecem bloqueados."
        );
        return;
      }

      setConsultationId(data.consultation.id);
      setConsentAccepted(data.consultation.consentAccepted);
      setConsentAcceptedAt(data.consultation.consentAcceptedAt);
      setConsentDeclined(false);
      setStatusMessage(
        data.consultation.consentAccepted
          ? "Consentimento aceito. A gravacao ja pode ser iniciada."
          : "Consentimento recusado. Gravacao e transcricao permanecem bloqueadas."
      );

      if (!initialConsultation && typeof window !== "undefined") {
        window.history.replaceState(null, "", `/consultations/${data.consultation.id}`);
      }
    } catch (consentError) {
      setError(
        consentError instanceof Error ? consentError.message : "Falha ao registrar consentimento."
      );
    } finally {
      setIsRegisteringConsent(false);
    }
  }

  async function startRecording() {
    resetAlerts();

    if (!hasConsent) {
      setError("Registre o consentimento do paciente antes de iniciar a gravacao.");
      return;
    }

    if (recordingStatus === "paused" && recorderRef.current?.state === "paused") {
      recorderRef.current.resume();
      recordingStartedAtRef.current = Date.now();
      setRecordingStatus("recording");
      await logClientAudit("RECORDING_STARTED", { resumed: true });
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Este navegador nao oferece suporte a gravacao de audio.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      recordingAccumulatedMsRef.current = 0;
      recordingStartedAtRef.current = Date.now();

      const preferredType = "audio/webm;codecs=opus";
      const options = MediaRecorder.isTypeSupported(preferredType)
        ? { mimeType: preferredType }
        : undefined;
      const recorder = new MediaRecorder(stream, options);

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const audioBlob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm"
        });
        stopStream();
        void transcribeAudio(audioBlob, {
          durationSeconds: lastRecordingDurationSecondsRef.current,
          source: "RECORDING"
        });
      };

      recorderRef.current = recorder;
      recorder.start(1000);
      setRecordingStatus("recording");
      setStatusMessage("Gravacao iniciada.");
      await logClientAudit("RECORDING_STARTED", { resumed: false });
    } catch {
      setError("Nao foi possivel acessar o microfone.");
      setRecordingStatus("idle");
      recordingStartedAtRef.current = null;
      recordingAccumulatedMsRef.current = 0;
    }
  }

  function pauseRecording() {
    resetAlerts();

    if (recorderRef.current?.state === "recording") {
      if (recordingStartedAtRef.current) {
        recordingAccumulatedMsRef.current += Date.now() - recordingStartedAtRef.current;
        recordingStartedAtRef.current = null;
      }

      recorderRef.current.pause();
      setRecordingStatus("paused");
      setStatusMessage("Gravacao pausada.");
    }
  }

  async function finishRecording() {
    resetAlerts();

    if (!recorderRef.current || !canFinish) {
      return;
    }

    setRecordingStatus("processing");
    const activeRecordingMs =
      recordingAccumulatedMsRef.current +
      (recordingStartedAtRef.current ? Date.now() - recordingStartedAtRef.current : 0);
    const durationSeconds =
      activeRecordingMs > 0 ? Math.max(1, Math.round(activeRecordingMs / 1000)) : 0;
    lastRecordingDurationSecondsRef.current = durationSeconds;
    setAudioDurationSeconds(durationSeconds);

    recordingStartedAtRef.current = null;
    recordingAccumulatedMsRef.current = 0;

    await logClientAudit("RECORDING_FINISHED", {
      chunks: chunksRef.current.length,
      durationSeconds
    });
    recorderRef.current.stop();
  }

  async function transcribeAudio(
    audioBlob: Blob,
    metadata: { durationSeconds?: number; source?: "RECORDING" | "UPLOAD" } = {}
  ) {
    if (!audioBlob.size) {
      setError("A gravacao ficou vazia. Tente novamente.");
      setRecordingStatus("idle");
      return;
    }

    setIsTranscribing(true);

    try {
      const file = new File([audioBlob], `consulta-${Date.now()}.webm`, {
        type: audioBlob.type || "audio/webm"
      });
      const formData = new FormData();
      formData.append("audio", file);
      formData.append("consultationId", consultationId);
      formData.append("durationSeconds", String(metadata.durationSeconds ?? 0));
      formData.append("source", metadata.source ?? "RECORDING");

      const response = await fetch("/api/transcribe", {
        method: "POST",
        body: formData
      });

      if (!response.ok) {
        throw new Error(await readApiMessage(response));
      }

      const data = (await response.json()) as { text: string };
      const mergedTranscript = [transcript.trim(), data.text.trim()]
        .filter(Boolean)
        .join("\n\n");

      setOriginalTranscript((current) => current || data.text.trim());
      setTranscript(mergedTranscript);
      setStatusMessage(
        "Transcricao concluida. Salve a consulta e use a documentacao estruturada segura."
      );
    } catch (transcriptionError) {
      setError(
        transcriptionError instanceof Error
          ? transcriptionError.message
          : "Falha ao transcrever o audio."
      );
    } finally {
      setIsTranscribing(false);
      setRecordingStatus("idle");
    }
  }

  function buildPayload() {
    return {
      patientName,
      patientAge,
      patientSex,
      chiefComplaint,
      specialty: effectiveSelectedSpecialty,
      transcript,
      subjective: transcript.trim() || initialConsultation?.subjective || "nao informado",
      objective: initialConsultation?.objective || "nao informado",
      assessment: "Campo documental sem conteudo decisional gerado por IA.",
      plan: "Campo documental sem conteudo decisional gerado por IA.",
      uncertainties: textToLines(uncertainties),
      missingInformation: textToLines(missingInformation),
      suggestedQuestions: [],
      missingDataChecklist: [],
      aiNotice: AI_REVIEW_NOTICE
    };
  }

  async function saveConsultation(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    resetAlerts();

    if (!hasConsent) {
      setError("Registre o consentimento antes de salvar a consulta.");
      return;
    }

    if (!reviewConfirmed) {
      setError("Confirme a revisao obrigatoria antes de salvar.");
      return;
    }

    setIsSaving(true);

    try {
      const response = await fetch(`/api/consultations/${consultationId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(buildPayload())
      });

      if (!response.ok) {
        throw new Error(await readApiMessage(response));
      }

      setStatusMessage("Consulta salva com sucesso.");
      router.refresh();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Falha ao salvar consulta.");
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteConsultation() {
    if (!consultationId) {
      return;
    }

    const confirmed = window.confirm(
      "Excluir esta consulta da lista? A exclusao permanente fica restrita a administradores."
    );

    if (!confirmed) {
      return;
    }

    resetAlerts();
    setIsDeleting(true);

    try {
      const response = await fetch(`/api/consultations/${consultationId}`, {
        method: "DELETE"
      });

      if (!response.ok) {
        throw new Error(await readApiMessage(response));
      }

      router.push("/dashboard");
      router.refresh();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Falha ao excluir consulta.");
      setIsDeleting(false);
    }
  }

  async function deleteAudioMetadata() {
    if (!consultationId) {
      return;
    }

    const confirmed = window.confirm("Excluir vinculo de audio desta consulta?");

    if (!confirmed) {
      return;
    }

    resetAlerts();

    try {
      const response = await fetch(`/api/consultations/${consultationId}/audio`, {
        method: "DELETE"
      });

      if (!response.ok) {
        throw new Error(await readApiMessage(response));
      }

      setStatusMessage("Audio excluido.");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Falha ao excluir audio.");
    }
  }

  return (
    <form className="consultation-workspace" onSubmit={saveConsultation}>
      <section className="workspace-header">
        <div>
          <p className="eyebrow">{consultationId ? "Consulta protegida" : "Nova consulta"}</p>
          <h1>Documentacao da consulta</h1>
          <p className="muted">
            Registre o consentimento, grave o relato e salve os dados para o fluxo estruturado
            seguro.
          </p>
        </div>

        {consultationId ? (
          <div className="workspace-actions">
            <button
              className="ghost-action"
              disabled={isBusy}
              type="button"
              onClick={deleteAudioMetadata}
            >
              <Trash2 aria-hidden size={17} />
              Excluir audio
            </button>
            <button
              className="danger-action"
              disabled={isBusy}
              type="button"
              onClick={deleteConsultation}
            >
              {isDeleting ? (
                <Loader2 className="spin" aria-hidden size={17} />
              ) : (
                <Trash2 aria-hidden size={17} />
              )}
              Excluir
            </button>
          </div>
        ) : null}
      </section>

      <section
        className={`intake-panel ${hasConsent ? "accepted" : ""}`}
        aria-label="Dados do paciente e consentimento"
      >
        <div className="section-heading intake-heading">
          <div>
            <p className="eyebrow">Dados da consulta</p>
            <h2>Paciente e consentimento LGPD</h2>
          </div>
          {hasConsent ? (
            <div className="consent-status compact">
              <CheckCircle2 aria-hidden size={18} />
              Registrado em {new Date(consentAcceptedAt).toLocaleString("pt-BR")}
            </div>
          ) : null}
        </div>

        <div className="intake-fields">
          <label>
            <span>Paciente</span>
            <input
              placeholder="Nome do paciente"
              type="text"
              value={patientName}
              onChange={handlePatientNameChange}
            />
          </label>
          <label>
            <span>Idade</span>
            <input
              placeholder="nao informado"
              type="text"
              value={patientAge}
              onChange={(event) => setPatientAge(event.target.value)}
            />
          </label>
          <label>
            <span>Sexo</span>
            <select
              value={patientSex}
              onChange={(event) =>
                setPatientSex(event.target.value as "FEMALE" | "MALE" | "OTHER" | "NOT_INFORMED")
              }
            >
              <option value="NOT_INFORMED">Nao informado</option>
              <option value="FEMALE">Feminino</option>
              <option value="MALE">Masculino</option>
              <option value="OTHER">Outro</option>
            </select>
          </label>
          <label>
            <span className="field-label-row">
              Especialidade
              {!canUseAdvancedTemplates ? (
                <small>[Templates por especialidade estao disponiveis a partir do plano Pro.]</small>
              ) : null}
            </span>
            <select
              value={effectiveSelectedSpecialty}
              onChange={(event) => setSelectedSpecialty(event.target.value as ClinicalSpecialtyId)}
            >
              {availableSpecialtyIds.map((specialtyId) => (
                <option key={specialtyId} value={specialtyId}>
                  {clinicalTemplates[specialtyId]?.label ?? specialtyId}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Queixa inicial</span>
            <input
              placeholder="Opcional"
              type="text"
              value={chiefComplaint}
              onChange={(event) => setChiefComplaint(event.target.value)}
            />
          </label>
        </div>

        {hasConsent ? null : consentDeclined ? (
          <div className="notice-stack">
            <p>Consentimento recusado. Gravacao, upload e transcricao permanecem bloqueados.</p>
            <p>Crie uma nova consulta se o paciente decidir aceitar posteriormente.</p>
          </div>
        ) : (
          <div className="consent-actions">
            <div className="consent-entry-row">
              <label>
                <span>CPF do paciente ou responsavel (opcional)</span>
                <input
                  placeholder="Nao obrigatorio"
                  type="text"
                  value={patientCpf}
                  onChange={handlePatientCpfChange}
                />
              </label>
              <label>
                <span>Nome do responsavel, se aplicavel</span>
                <input
                  placeholder="Menor ou incapaz"
                  type="text"
                  value={responsibleName}
                  onChange={(event) => setResponsibleName(event.target.value)}
                />
              </label>
              <label>
                <span>Relacao do responsavel</span>
                <input
                  placeholder="Mae, pai, tutor..."
                  type="text"
                  value={responsibleRelation}
                  onChange={(event) => setResponsibleRelation(event.target.value)}
                />
              </label>
            </div>
            <div className="consent-review-row">
              <div className="consent-copy-stack">
                <label className="checkbox-line consent-checkbox-line">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(event) => setConsentChecked(event.target.checked)}
                  />
                  <span>Paciente orientado sobre gravacao, transcricao, IA e revisao.</span>
                </label>
                <p className="clinical-notice-inline" title={AI_REVIEW_NOTICE}>
                  Documento com IA; revisao obrigatoria; nao substitui julgamento, diagnostico ou
                  conduta; profissional responsavel.
                </p>
              </div>
              <div className="consent-button-row">
                <button
                  className="primary-action"
                  disabled={isRegisteringConsent || !consentChecked}
                  type="button"
                  onClick={() => submitConsent(true)}
                >
                  {isRegisteringConsent ? (
                    <Loader2 className="spin" aria-hidden size={17} />
                  ) : (
                    <ShieldCheck aria-hidden size={17} />
                  )}
                  Registrar consentimento
                </button>
                <button
                  className="danger-action"
                  disabled={isRegisteringConsent}
                  type="button"
                  onClick={() => submitConsent(false)}
                >
                  Recusar
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="recorder-panel" aria-label="Gravador">
        <div>
          <p className="eyebrow">Gravacao</p>
          <h2>Relato do paciente</h2>
        </div>
        <span className={`recording-badge ${recordingStatus}`}>{recordingLabel}</span>
        <span className="recording-badge">{durationLabel}</span>
        <div className="recording-controls">
          <button
            className="record-button"
            disabled={!hasConsent || (isBusy && recordingStatus !== "paused")}
            type="button"
            onClick={startRecording}
          >
            {recordingStatus === "paused" ? (
              <Play aria-hidden size={18} />
            ) : (
              <Mic aria-hidden size={18} />
            )}
            {recordingStatus === "paused" ? "Retomar" : "Iniciar gravacao"}
          </button>
          <button className="control-button" disabled={!canPause} type="button" onClick={pauseRecording}>
            <Pause aria-hidden size={18} />
            Pausar
          </button>
          <button className="control-button danger" disabled={!canFinish} type="button" onClick={finishRecording}>
            <Square aria-hidden size={18} />
            Finalizar
          </button>
        </div>
      </section>

      <section className="editor-grid">
        <div className="editor-panel transcript-panel">
          <div className="section-heading">
            <h2>Transcricao editavel</h2>
          </div>
          {originalTranscript ? (
            <label>
              <span>Transcricao original</span>
              <textarea
                ref={originalTranscriptTextareaRef}
                className="readonly-textarea"
                readOnly
                value={originalTranscript}
              />
            </label>
          ) : null}
          <textarea
            ref={transcriptTextareaRef}
            className="large-textarea"
            placeholder="A transcricao editavel aparecera aqui apos finalizar a gravacao ou enviar audio."
            value={transcript}
            onChange={(event) => {
              setTranscript(event.target.value);
              resizeTextareaElement(event.currentTarget);
            }}
          />
        </div>

        <div className="editor-panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Modo documental</p>
              <h2>Geracao antiga desativada</h2>
            </div>
            <span className="review-chip">seguro</span>
          </div>
          <p className="muted">
            A organizacao revisavel deve ser feita pela documentacao estruturada segura depois que
            a consulta for salva.
          </p>
        </div>
      </section>

      <section className="review-confirmation-panel">
        <div className="review-confirmation-copy">
          <label className="checkbox-line">
            <input
              type="checkbox"
              checked={reviewConfirmed}
              onChange={(event) => setReviewConfirmed(event.target.checked)}
            />
            <span>Confirmo que revisei os dados documentais antes de salvar.</span>
          </label>
          <p>
            Finalidade: documentacao revisavel. IA apenas como apoio para transcricao e
            organizacao documental. Respeitar sigilo, privacidade e legislacao aplicavel.
          </p>
        </div>
        <div className="review-action-row">
          <button className="primary-action" disabled={isBusy} type="submit">
            {isSaving ? (
              <Loader2 className="spin" aria-hidden size={17} />
            ) : (
              <Save aria-hidden size={17} />
            )}
            Salvar
          </button>
        </div>
      </section>

      {error || statusMessage ? (
        <div className="toast-stack" role="status" aria-live="polite">
          {error ? <p className="alert error">{error}</p> : null}
          {statusMessage ? <p className="alert success">{statusMessage}</p> : null}
        </div>
      ) : null}

      {billing ? (
        <section className={`billing-inline ${billing.usage.nearLimit ? "warning" : ""}`}>
          <div>
            <p className="eyebrow">Plano {billing.plan.name}</p>
            <p>
              {billing.usage.consultationLimit === null
                ? "Consultas ilimitadas com politica de uso justo."
                : `${billing.usage.monthlyConsultations}/${billing.usage.consultationLimit} consultas usadas neste mes.`}
            </p>
          </div>
          {!billing.usage.canCreateConsultation ? (
            <Link className="primary-action" href="/pricing">
              Fazer upgrade
            </Link>
          ) : null}
        </section>
      ) : null}

      <section className="template-panel">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Template documental</p>
            <h2>{selectedTemplate.label}</h2>
          </div>
          <span className="review-chip">modo piloto</span>
        </div>
        <p className="muted">
          Templates ficam limitados a organizacao documental nesta versao. Itens decisorios nao sao
          exibidos nas telas ativas do piloto.
        </p>
      </section>
    </form>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  FileText,
  History,
  Loader2,
  Mic,
  Pause,
  Play,
  Save,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  X
} from "lucide-react";
import { ClinicalNoteEditor } from "@/components/ClinicalNoteEditor";
import {
  clinicalSpecialtyIds,
  clinicalTemplates,
  getTemplateGuidance,
  type ClinicalSpecialtyId
} from "@/lib/clinical-templates";

const AI_REVIEW_NOTICE =
  "Documento gerado com apoio de IA e sujeito à revisão médica obrigatória. A ferramenta não substitui julgamento clínico, diagnóstico ou conduta médica.";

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

type GeneratedNoteResponse = {
  note: {
    subjective: string;
    objective: string;
    assessment: string;
    plan: string;
    uncertainties: string[];
    missingInformation: string[];
    suggestedQuestions: string[];
    missingDataChecklist: string[];
    aiNotice: string;
  };
};

type PatientHistoryLookupResponse = {
  matched: boolean;
  matchCount: number;
  primaryPatientName: string;
  suggestions: Array<{
    name: string;
    age: string;
    sex: string;
    count: number;
    lastConsultationAt: string;
  }>;
};

type PatientHistoryAnalysisResponse = {
  report: string;
  generatedAt: string;
  totalRecords: number;
  firstConsultationAt: string;
  lastConsultationAt: string;
  patientName: string;
  records: Array<{
    id: string;
    date: string;
    specialty: string;
    chiefComplaint: string;
  }>;
};

function linesToText(lines: string[]) {
  return lines.join("\n");
}

function textToLines(value: string) {
  const lines = value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  return lines.length ? lines : ["nao informado"];
}

function normalizePatientName(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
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
  const [subjective, setSubjective] = useState(initialConsultation?.subjective ?? "");
  const [objective, setObjective] = useState(initialConsultation?.objective ?? "");
  const [assessment, setAssessment] = useState(initialConsultation?.assessment ?? "");
  const [plan, setPlan] = useState(initialConsultation?.plan ?? "");
  const [uncertainties, setUncertainties] = useState(
    linesToText(initialConsultation?.uncertainties ?? ["nao informado"])
  );
  const [missingInformation, setMissingInformation] = useState(
    linesToText(initialConsultation?.missingInformation ?? ["nao informado"])
  );
  const [suggestedQuestions, setSuggestedQuestions] = useState(
    linesToText(
      initialConsultation?.suggestedQuestions?.length
        ? initialConsultation.suggestedQuestions
        : clinicalTemplates[initialTemplateSpecialty].suggestedQuestions
    )
  );
  const [missingDataChecklist, setMissingDataChecklist] = useState(
    linesToText(
      initialConsultation?.missingDataChecklist?.length
        ? initialConsultation.missingDataChecklist
        : clinicalTemplates[initialTemplateSpecialty].missingDataChecklist
    )
  );
  const [recordingStatus, setRecordingStatus] = useState<RecordingStatus>("idle");
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [audioDurationSeconds, setAudioDurationSeconds] = useState(
    initialConsultation?.recordingDurationSeconds ?? 0
  );
  const [isRegisteringConsent, setIsRegisteringConsent] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [error, setError] = useState("");
  const [historyLookup, setHistoryLookup] = useState<PatientHistoryLookupResponse | null>(null);
  const [isCheckingHistory, setIsCheckingHistory] = useState(false);
  const [isAnalyzingHistory, setIsAnalyzingHistory] = useState(false);
  const [historyAnalysisOpen, setHistoryAnalysisOpen] = useState(false);
  const [historyAnalysis, setHistoryAnalysis] =
    useState<PatientHistoryAnalysisResponse | null>(null);
  const [historyAnalysisError, setHistoryAnalysisError] = useState("");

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
  const templateGuidance = useMemo(
    () => getTemplateGuidance(effectiveSelectedSpecialty, chiefComplaint),
    [chiefComplaint, effectiveSelectedSpecialty]
  );
  const activeComplaintTemplate = templateGuidance.complaint;
  const hasHistoryMatch = Boolean(historyLookup?.matched && historyLookup.matchCount > 0);
  const canPause = recordingStatus === "recording";
  const canFinish = recordingStatus === "recording" || recordingStatus === "paused";
  const isBusy =
    isRegisteringConsent ||
    isTranscribing ||
    isGenerating ||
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
    if (!audioDurationSeconds) return "Duração: não informada";
    const minutes = Math.floor(audioDurationSeconds / 60);
    const seconds = audioDurationSeconds % 60;
    return `Duração: ${minutes ? `${minutes}min ` : ""}${seconds}s`;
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

  useEffect(() => {
    const name = patientName.trim();
    const cpf = patientCpf.trim();
    const cpfDigits = cpf.replace(/\D/g, "");

    if (name.length < 3 && cpfDigits.length < 4) {
      setHistoryLookup(null);
      setIsCheckingHistory(false);
      return;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(async () => {
      setIsCheckingHistory(true);

      try {
        const params = new URLSearchParams();
        if (name) params.set("name", name);
        if (cpf) params.set("cpf", cpf);

        const response = await fetch(`/api/patients/history?${params.toString()}`, {
          signal: controller.signal
        });

        if (!response.ok) {
          throw new Error(await readApiMessage(response));
        }

        const data = (await response.json()) as PatientHistoryLookupResponse;
        setHistoryLookup(data);

        const suggestedName = data.primaryPatientName.trim();
        const normalizedCurrentName = normalizePatientName(name);
        const normalizedSuggestedName = normalizePatientName(suggestedName);
        const shouldAutoFillByCpf = !name && cpfDigits.length >= 4;
        const shouldAutoFillUniqueName =
          data.suggestions.length === 1 &&
          normalizedCurrentName &&
          normalizedSuggestedName.startsWith(normalizedCurrentName) &&
          normalizedCurrentName !== normalizedSuggestedName;

        if (suggestedName && (shouldAutoFillByCpf || shouldAutoFillUniqueName)) {
          setPatientName(suggestedName);
        }
      } catch (lookupError) {
        if (lookupError instanceof DOMException && lookupError.name === "AbortError") {
          return;
        }

        setHistoryLookup(null);
      } finally {
        if (!controller.signal.aborted) {
          setIsCheckingHistory(false);
        }
      }
    }, 350);

    return () => {
      controller.abort();
      window.clearTimeout(timeoutId);
    };
  }, [patientName, patientCpf]);

  function resetAlerts() {
    setError("");
    setStatusMessage("");
  }

  function handlePatientNameChange(event: ChangeEvent<HTMLInputElement>) {
    setPatientName(event.target.value);
    setHistoryAnalysisError("");
  }

  function handlePatientCpfChange(event: ChangeEvent<HTMLInputElement>) {
    setPatientCpf(event.target.value);
    setHistoryAnalysisError("");
  }

  async function runHistoryAnalysis() {
    resetAlerts();
    setHistoryAnalysisError("");

    if (!hasHistoryMatch) {
      setHistoryAnalysisError("Hist\u00f3rico ainda n\u00e3o identificado para este paciente.");
      return;
    }

    setIsAnalyzingHistory(true);

    try {
      const response = await fetch("/api/patients/history-analysis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientName,
          patientCpf
        })
      });

      if (!response.ok) {
        throw new Error(await readApiMessage(response));
      }

      const data = (await response.json()) as PatientHistoryAnalysisResponse;
      setHistoryAnalysis(data);
      setHistoryAnalysisOpen(true);
    } catch (analysisError) {
      setHistoryAnalysisError(
        analysisError instanceof Error
          ? analysisError.message
          : "Falha ao gerar an\u00e1lise hist\u00f3rica."
      );
    } finally {
      setIsAnalyzingHistory(false);
    }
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
    if (!consultationId) {
    }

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
      setError("Informe o nome do paciente ou do responsável.");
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
          ? "Consentimento aceito. A gravação já pode ser iniciada."
          : "Consentimento recusado. Gravação e transcrição permanecem bloqueadas."
      );

      if (!initialConsultation && typeof window !== "undefined") {
        window.history.replaceState(null, "", `/consultations/${data.consultation.id}`);
      }
    } catch (consentError) {
      setError(
        consentError instanceof Error
          ? consentError.message
          : "Falha ao registrar consentimento."
      );
    } finally {
      setIsRegisteringConsent(false);
    }
  }

  async function registerConsent() {
    await submitConsent(true);
  }

  async function declineConsent() {
    await submitConsent(false);
  }

  function applyTemplateGuidance() {
    if (!canUseAdvancedTemplates && effectiveSelectedSpecialty !== "clinica_medica") {
      setError("Templates avançados estão disponíveis a partir do plano Pro.");
      return;
    }

    setSuggestedQuestions(linesToText(templateGuidance.suggestedQuestions));
    setMissingDataChecklist(linesToText(templateGuidance.missingDataChecklist));
    setStatusMessage(
      activeComplaintTemplate
        ? "Perguntas e lacunas da queixa principal aplicadas."
        : "Perguntas e lacunas da especialidade aplicadas."
    );
  }

  async function startRecording() {
    resetAlerts();

    if (!hasConsent) {
      setError("Registre o consentimento do paciente antes de iniciar a gravação.");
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
      setError("Este navegador não oferece suporte à gravação de áudio.");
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
      setStatusMessage("Gravação iniciada.");
      await logClientAudit("RECORDING_STARTED", { resumed: false });
    } catch {
      setError("Não foi possível acessar o microfone.");
      setRecordingStatus("idle");
      recordingStartedAtRef.current = null;
      recordingAccumulatedMsRef.current = 0;
      stopStream();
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
      setStatusMessage("Gravação pausada.");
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
      setError("A gravação ficou vazia. Tente novamente.");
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
      setStatusMessage("Transcrição concluída. Gerando nota SOAP...");
      await generateClinicalNote(mergedTranscript);
    } catch (transcriptionError) {
      setError(
        transcriptionError instanceof Error
          ? transcriptionError.message
          : "Falha ao transcrever o áudio."
      );
    } finally {
      setIsTranscribing(false);
      setRecordingStatus("idle");
    }
  }

  async function generateClinicalNote(sourceTranscript = transcript) {
    resetAlerts();

    if (!hasConsent) {
      setError("Registre o consentimento antes de gerar uma nota clínica.");
      return;
    }

    if (!sourceTranscript.trim()) {
      setError("Adicione uma transcrição antes de gerar a nota clínica.");
      return;
    }

    setIsGenerating(true);

    try {
      const response = await fetch("/api/generate-note", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          consultationId,
          transcript: sourceTranscript,
          patientName,
          patientAge,
          chiefComplaint,
          specialty: effectiveSelectedSpecialty
        })
      });

      if (!response.ok) {
        throw new Error(await readApiMessage(response));
      }

      const data = (await response.json()) as GeneratedNoteResponse;

      setSubjective(data.note.subjective);
      setObjective(data.note.objective);
      setAssessment(data.note.assessment);
      setPlan(data.note.plan);
      setUncertainties(linesToText(data.note.uncertainties));
      setMissingInformation(linesToText(data.note.missingInformation));
      setSuggestedQuestions(linesToText(data.note.suggestedQuestions));
      setMissingDataChecklist(linesToText(data.note.missingDataChecklist));
      setStatusMessage("Nota SOAP gerada. Revise e edite antes de salvar.");
    } catch (generationError) {
      setError(
        generationError instanceof Error
          ? generationError.message
          : "Falha ao gerar a nota clínica."
      );
    } finally {
      setIsGenerating(false);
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
      subjective,
      objective,
      assessment,
      plan,
      uncertainties: textToLines(uncertainties),
      missingInformation: textToLines(missingInformation),
      suggestedQuestions: textToLines(suggestedQuestions),
      missingDataChecklist: textToLines(missingDataChecklist),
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
      setError("Confirme a revisão médica obrigatória antes de salvar como revisada.");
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
      "Excluir esta consulta da lista? A exclusão permanente fica restrita a administradores."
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
      setError(
        deleteError instanceof Error ? deleteError.message : "Falha ao excluir consulta."
      );
      setIsDeleting(false);
    }
  }

  async function deleteAudioMetadata() {
    if (!consultationId) {
      return;
    }

    const confirmed = window.confirm(
      "Excluir vínculo de áudio desta consulta? A nota clínica e a transcrição revisável serão preservadas."
    );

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

      setStatusMessage("Áudio excluído separadamente da nota clínica.");
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : "Falha ao excluir áudio."
      );
    }
  }

  return (
    <form className="consultation-workspace" onSubmit={saveConsultation}>
      <section className="workspace-header">
        <div>
          <p className="eyebrow">{consultationId ? "Consulta protegida" : "Nova consulta"}</p>
          <h1>Primeira consulta</h1>
          <p className="muted">
            Registre o consentimento, grave o relato e revise a nota antes de salvar.
          </p>
        </div>

        {consultationId ? (
          <div className="workspace-actions">
            <Link className="ghost-action" href={`/consultations/${consultationId}/pipeline`}>
              <FileText aria-hidden size={17} />
              Pipeline IA
            </Link>
            <button
              className="ghost-action"
              disabled={isBusy}
              type="button"
              onClick={deleteAudioMetadata}
            >
              <Trash2 aria-hidden size={17} />
              Excluir áudio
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
              list="patient-name-suggestions"
              placeholder="Nome do paciente"
              type="text"
              value={patientName}
              onChange={handlePatientNameChange}
            />
            <datalist id="patient-name-suggestions">
              {historyLookup?.suggestions.map((suggestion) => (
                <option
                  key={`${suggestion.name}-${suggestion.lastConsultationAt}`}
                  value={suggestion.name}
                >
                  {suggestion.count} {"consulta(s) no hist\u00f3rico"}
                </option>
              ))}
            </datalist>
          </label>
          <label>
            <span>Idade</span>
            <input
              placeholder="não informado"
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
              <option value="NOT_INFORMED">Não informado</option>
              <option value="FEMALE">Feminino</option>
              <option value="MALE">Masculino</option>
              <option value="OTHER">Outro</option>
            </select>
          </label>
          <label>
            <span className="field-label-row">
              Especialidade
              {!canUseAdvancedTemplates ? (
                <small>[Templates por especialidade estão disponíveis a partir do plano Pro.]</small>
              ) : null}
            </span>
            <select
              value={effectiveSelectedSpecialty}
              onChange={(event) => {
                const specialty = event.target.value as ClinicalSpecialtyId;
                setSelectedSpecialty(specialty);
                const guidance = getTemplateGuidance(specialty, chiefComplaint);
                setSuggestedQuestions(linesToText(guidance.suggestedQuestions));
                setMissingDataChecklist(linesToText(guidance.missingDataChecklist));
              }}
            >
              {availableSpecialtyIds.map((specialtyId) => (
                <option key={specialtyId} value={specialtyId}>
                  {clinicalTemplates[specialtyId]?.label ?? specialtyId}
                </option>
              ))}
            </select>
          </label>
          <div className="field-control">
            <div className="field-label-row">
              <label htmlFor="chief-complaint">Queixa inicial</label>
              <button
                aria-label="SUGERIR PERGUNTAS"
                className="ai-suggest-button"
                disabled={!chiefComplaint.trim()}
                title="SUGERIR PERGUNTAS"
                type="button"
                onClick={applyTemplateGuidance}
              >
                <Sparkles aria-hidden size={15} />
              </button>
            </div>
            <input
              id="chief-complaint"
              placeholder="Opcional"
              type="text"
              value={chiefComplaint}
              onChange={(event) => setChiefComplaint(event.target.value)}
            />
          </div>
        </div>

        {hasConsent ? null : consentDeclined ? (
          <div className="notice-stack">
            <p>Consentimento recusado. Gravação, upload e IA estão bloqueados.</p>
            <p>Crie uma nova consulta se o paciente decidir aceitar posteriormente.</p>
          </div>
        ) : (
          <div className="consent-actions">
            <div className="consent-entry-row">
              <label>
                <span>CPF do paciente ou responsável (opcional)</span>
                <input
                  placeholder="Não obrigatório"
                  type="text"
                  value={patientCpf}
                  onChange={handlePatientCpfChange}
                />
              </label>
              <label>
                <span>Nome do responsável, se aplicável</span>
                <input
                  placeholder="Menor ou incapaz"
                  type="text"
                  value={responsibleName}
                  onChange={(event) => setResponsibleName(event.target.value)}
                />
              </label>
              <label>
                <span>Relação do responsável</span>
                <input
                  placeholder="Mãe, pai, tutor..."
                  type="text"
                  value={responsibleRelation}
                  onChange={(event) => setResponsibleRelation(event.target.value)}
                />
              </label>
              <div className="history-analysis-control">
                <span className="history-analysis-hint">
                  {isCheckingHistory
                    ? "Verificando hist\u00f3rico..."
                    : hasHistoryMatch
                      ? `${historyLookup?.matchCount ?? 0} registro(s) encontrado(s).`
                      : "Inativa at\u00e9 identificar hist\u00f3rico."}
                </span>
                <button
                  className="secondary-action history-analysis-button"
                  disabled={!hasHistoryMatch || isAnalyzingHistory}
                  title={
                    hasHistoryMatch
                      ? "Abrir an\u00e1lise hist\u00f3rica do paciente"
                      : "Dispon\u00edvel quando o paciente tiver consultas anteriores"
                  }
                  type="button"
                  onClick={runHistoryAnalysis}
                >
                  {isAnalyzingHistory ? (
                    <Loader2 className="spin" aria-hidden size={16} />
                  ) : (
                    <History aria-hidden size={16} />
                  )}
                  {"An\u00e1lise Hist\u00f3rica"}
                </button>
                {historyAnalysisError ? (
                  <span className="history-analysis-error">{historyAnalysisError}</span>
                ) : null}
              </div>
            </div>
            <div className="consent-review-row">
              <div className="consent-copy-stack">
                <label className="checkbox-line consent-checkbox-line">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(event) => setConsentChecked(event.target.checked)}
                  />
                  <span>
                    Paciente orientado sobre gravação, transcrição, IA e revisão médica.
                  </span>
                </label>
                <p
                  className="clinical-notice-inline"
                  title="Documento gerado com apoio de IA, sujeito à revisão médica obrigatória; não substitui julgamento clínico, diagnóstico ou conduta; médico responsável pela revisão final."
                >
                  Documento com IA; revisão médica obrigatória; não substitui julgamento,
                  diagnóstico ou conduta; médico responsável.
                </p>
              </div>
              <div className="consent-button-row">
                <button
                  className="primary-action"
                  disabled={isRegisteringConsent || !consentChecked}
                  type="button"
                  onClick={registerConsent}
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
                  onClick={declineConsent}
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
          <p className="eyebrow">Gravação</p>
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
            {recordingStatus === "paused" ? "Retomar" : "Iniciar gravação"}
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
            <h2>Transcrição editável</h2>
            <button
              className="secondary-action"
              disabled={isGenerating || !transcript.trim() || !hasConsent}
              type="button"
              onClick={() => generateClinicalNote()}
            >
              {isGenerating ? (
                <Loader2 className="spin" aria-hidden size={16} />
              ) : (
                <Sparkles aria-hidden size={16} />
              )}
              Gerar SOAP
            </button>
          </div>
          {originalTranscript ? (
            <label>
              <span>Transcrição original</span>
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
            placeholder="A transcrição editável aparecerá aqui após finalizar a gravação ou enviar áudio."
            value={transcript}
            onChange={(event) => {
              setTranscript(event.target.value);
              resizeTextareaElement(event.currentTarget);
            }}
          />
        </div>

        <ClinicalNoteEditor
          assessment={assessment}
          objective={objective}
          plan={plan}
          subjective={subjective}
          onAssessmentChange={setAssessment}
          onObjectiveChange={setObjective}
          onPlanChange={setPlan}
          onSubjectiveChange={setSubjective}
        />
      </section>

      <section className="review-confirmation-panel">
        <div className="review-confirmation-copy">
          <label className="checkbox-line">
            <input
              type="checkbox"
              checked={reviewConfirmed}
              onChange={(event) => setReviewConfirmed(event.target.checked)}
            />
            <span>
              Confirmo que revisei transcrição, nota SOAP, inferências, lacunas e plano antes
              de salvar como revisada ou exportar.
            </span>
          </label>
          <p>
            Finalidade: documentação clínica revisável. IA apenas como apoio, sujeita a erros
            ou omissões. Respeitar sigilo, privacidade e legislação aplicável.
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

      <section className="editor-panel details-panel">
        <label>
          <span>Informações incertas</span>
          <textarea
            value={uncertainties}
            onChange={(event) => setUncertainties(event.target.value)}
          />
        </label>
        <label>
          <span>Informações não informadas</span>
          <textarea
            value={missingInformation}
            onChange={(event) => setMissingInformation(event.target.value)}
          />
        </label>
        <label>
          <span>Perguntas complementares sugeridas</span>
          <textarea
            value={suggestedQuestions}
            onChange={(event) => setSuggestedQuestions(event.target.value)}
          />
        </label>
        <label>
          <span>Checklist de lacunas importantes</span>
          <textarea
            value={missingDataChecklist}
            onChange={(event) => setMissingDataChecklist(event.target.value)}
          />
        </label>
      </section>

      {billing ? (
        <section className={`billing-inline ${billing.usage.nearLimit ? "warning" : ""}`}>
          <div>
            <p className="eyebrow">Plano {billing.plan.name}</p>
            <p>
              {billing.usage.consultationLimit === null
                ? "Consultas ilimitadas com política de uso justo."
                : `${billing.usage.monthlyConsultations}/${billing.usage.consultationLimit} consultas usadas neste mês.`}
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
            <p className="eyebrow">Template clínico</p>
            <h2>{selectedTemplate.label}</h2>
          </div>
          <span className="review-chip">sugestivo</span>
        </div>
        <div className="template-grid">
          <div>
            <h3>Anamnese específica</h3>
            <ul>
              {selectedTemplate.anamnesisStructure.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3>Campos obrigatórios sugeridos</h3>
            <ul>
              {selectedTemplate.requiredFields.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3>Perguntas complementares</h3>
            <ul>
              {templateGuidance.suggestedQuestions.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3>Lacunas importantes</h3>
            <ul>
              {templateGuidance.missingDataChecklist.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3>Revisão obrigatória</h3>
            <p>Itens sensíveis do template ficam ocultos no modo documental.</p>
          </div>
          <div>
            <h3>SOAP adaptado</h3>
            <ul>
              <li>S: {selectedTemplate.soapAdaptation.subjective.join(", ")}</li>
              <li>O: {selectedTemplate.soapAdaptation.objective.join(", ")}</li>
              <li>A: {selectedTemplate.soapAdaptation.assessment.join(", ")}</li>
              <li>P: {selectedTemplate.soapAdaptation.plan.join(", ")}</li>
            </ul>
          </div>
          <div>
            <h3>Checklist antes de revisar</h3>
            <ul>
              {selectedTemplate.reviewChecklist.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
        {selectedTemplate.complaintSpecific.length ? (
          <div className="complaint-grid">
            {selectedTemplate.complaintSpecific.map((item) => (
              <article key={item.complaint}>
                <h3>{item.complaint}</h3>
                <p>Campos: {item.fields.join(", ")}</p>
                <p>Perguntas: {item.questions.join(" | ")}</p>
                <p>Revisão: itens sensíveis ocultos no modo documental.</p>
              </article>
            ))}
          </div>
        ) : null}
      </section>

      {historyAnalysisOpen && historyAnalysis ? (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="history-analysis-title"
        >
          <section className="history-analysis-modal">
            <div className="history-analysis-header">
              <div>
                <p className="eyebrow">{"An\u00e1lise hist\u00f3rica"}</p>
                <h2 id="history-analysis-title">{historyAnalysis.patientName}</h2>
                <p className="muted">
                  {historyAnalysis.totalRecords} consulta(s) analisada(s)
                  {historyAnalysis.firstConsultationAt && historyAnalysis.lastConsultationAt
                    ? ` entre ${new Date(historyAnalysis.firstConsultationAt).toLocaleDateString(
                        "pt-BR"
                      )} e ${new Date(historyAnalysis.lastConsultationAt).toLocaleDateString(
                        "pt-BR"
                      )}`
                    : "."}
                </p>
              </div>
              <button
                className="icon-button"
                aria-label={"Fechar an\u00e1lise hist\u00f3rica"}
                type="button"
                onClick={() => setHistoryAnalysisOpen(false)}
              >
                <X aria-hidden size={18} />
              </button>
            </div>

            <div className="history-analysis-report">
              {historyAnalysis.report}
            </div>

            <div className="history-analysis-records">
              <h3>Consultas consideradas</h3>
              <ul>
                {historyAnalysis.records.map((record) => (
                  <li key={record.id}>
                    {new Date(record.date).toLocaleDateString("pt-BR")} - {record.specialty}
                    {record.chiefComplaint ? ` - ${record.chiefComplaint}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>
      ) : null}
    </form>
  );
}

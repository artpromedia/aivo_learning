/**
 * useSpeechInput — React hook for capturing learner speech via Web Speech
 * API (preferred) or a MediaRecorder + /api/ai/transcribe fallback.
 *
 * Extracted from apps/web/src/components/stage/useSpeechInput.ts as part of
 * the §8 #2 Stage extraction (v2.1).
 */
"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export type SpeechInputStatus = "idle" | "requesting_permission" | "listening" | "finishing" | "processing" | "cancelled" | "failed" | "error";

export const HOMEWORK_SPEECH_CAPTURE_BUILD = "web-homework@1" as const;

export interface UseSpeechInputOptions {
  locale?: string;
  onResult?: (transcript: string) => void;
  onError?: (error: SpeechInputError) => void;
  maxDurationMs?: number;
  /**
   * Bearer token forwarded to /api/ai/transcribe. The endpoint requires a
   * signed-in user; without this the MediaRecorder fallback path will 401.
   */
  authToken?: string | null;
  sessionId?: string | null;
  turnId?: string | null;
  captureEnabled?: boolean;
  approvedCaptureBuild?: boolean;
  captureBuild?: string;
}

export type SpeechInputError =
  | "permission_denied"
  | "no_speech"
  | "unsupported"
  | "network"
  | "transcription_failed"
  | "audio_capture";

export interface SpeechInputApi {
  status: SpeechInputStatus;
  transcript: string;
  error: SpeechInputError | null;
  isSupported: boolean;
  start: () => Promise<void>;
  finish: () => void;
  cancel: () => void;
  stop: () => void;
  reset: () => void;
}

const MAX_RECORDED_BYTES = 5 * 1024 * 1024;

function pickRecorderMime(): string | undefined {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") return undefined;
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
  for (const m of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(m)) return m;
    } catch {
      // older browsers
    }
  }
  return undefined;
}

function getWebSpeech(): any {
  if (typeof window === "undefined") return null;
  return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  let binary = "";
  const bytes = new Uint8Array(buf);
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(
      null,
      Array.from(bytes.subarray(i, i + chunk)) as unknown as number[],
    );
  }
  return typeof window !== "undefined" ? window.btoa(binary) : "";
}

export function useSpeechInput(opts: UseSpeechInputOptions = {}): SpeechInputApi {
  const {
    onResult,
    onError,
    maxDurationMs = 20000,
    authToken,
    sessionId,
    turnId,
    captureEnabled = false,
    approvedCaptureBuild = true,
    captureBuild = HOMEWORK_SPEECH_CAPTURE_BUILD,
  } = opts;
  const trimmedBuild = captureBuild.trim();
  const buildApproved = approvedCaptureBuild && trimmedBuild.length > 0 && trimmedBuild.length <= 128;
  const effectiveCaptureEnabled = captureEnabled && buildApproved;
  const policyRequestKey = `${sessionId ?? ""}:${turnId ?? ""}:${effectiveCaptureEnabled}:${trimmedBuild}:${opts.locale ?? ""}`;
  const [status, setStatus] = useState<SpeechInputStatus>("idle");
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState<SpeechInputError | null>(null);

  const recognitionRef = useRef<any>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelledRef = useRef(false);
  const mountedRef = useRef(true);
  const generationRef = useRef(0);
  const activeContextRef = useRef<{ generation: number; sessionId: string; turnId: string; responseLanguage: string } | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const [capturePolicyState, setCapturePolicyState] = useState<{
    key: string;
    policy: { allowed: boolean; responseLanguage: string | null } | null;
  } | null>(null);
  const capturePolicy = capturePolicyState?.key === policyRequestKey ? capturePolicyState.policy : null;

  const recorderSupported =
    typeof window !== "undefined" &&
    typeof MediaRecorder !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia;
  const webSpeechSupported = !!getWebSpeech();
  const isSupported = buildApproved && (webSpeechSupported || recorderSupported);

  useEffect(() => {
    if (!effectiveCaptureEnabled || !sessionId || !turnId) {
      setCapturePolicyState(null);
      return;
    }
    const controller = new AbortController();
    const query = new URLSearchParams({ sessionId, turnId });
    setCapturePolicyState(null);
    void fetch(`/api/bff/family/api/family/learner/capture-policy?${query.toString()}`, {
      credentials: "same-origin",
      cache: "no-store",
      headers: { "x-aivo-capture-build": trimmedBuild },
      signal: controller.signal,
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (controller.signal.aborted) return;
        setCapturePolicyState({
          key: policyRequestKey,
          policy:
            data && typeof data.allowed === "boolean"
              ? { allowed: data.allowed, responseLanguage: typeof data.responseLanguage === "string" ? data.responseLanguage : null }
              : null,
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) setCapturePolicyState({ key: policyRequestKey, policy: null });
      });
    return () => controller.abort();
  }, [effectiveCaptureEnabled, sessionId, turnId, policyRequestKey, trimmedBuild]);

  const cleanupAudio = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {}
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cleanupAudio();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {}
        recognitionRef.current = null;
      }
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [cleanupAudio]);

  const safeSet = useCallback(<T>(setter: (v: T) => void, v: T) => {
    if (mountedRef.current) setter(v);
  }, []);

  const fail = useCallback(
    (kind: SpeechInputError, generation?: number) => {
      if (generation !== undefined && activeContextRef.current?.generation !== generation) return;
      activeContextRef.current = null;
      generationRef.current += 1;
      safeSet(setStatus, "failed" as SpeechInputStatus);
      safeSet(setError, kind);
      onError?.(kind);
    },
    [onError, safeSet],
  );

  const finish = useCallback(
    (text: string, generation?: number) => {
      if (generation !== undefined && activeContextRef.current?.generation !== generation) return;
      activeContextRef.current = null;
      generationRef.current += 1;
      safeSet(setTranscript, text);
      safeSet(setStatus, "idle" as SpeechInputStatus);
      if (text) onResult?.(text);
      else onError?.("no_speech");
      if (!text) safeSet(setError, "no_speech" as SpeechInputError);
    },
    [onError, onResult, safeSet],
  );

  const startWebSpeech = useCallback((generation: number, responseLanguage: string): boolean => {
    const Ctor = getWebSpeech();
    if (!Ctor) return false;
    try {
      const rec = new Ctor();
      rec.lang = responseLanguage;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.continuous = false;
      let captured = "";
      rec.onresult = (event: any) => {
        if (activeContextRef.current?.generation !== generation) return;
        const result = event.results?.[0]?.[0]?.transcript;
        if (typeof result === "string") captured = result.trim();
      };
      rec.onerror = (event: any) => {
        if (activeContextRef.current?.generation !== generation) return;
        const code = event?.error;
        if (code === "not-allowed" || code === "service-not-allowed") fail("permission_denied", generation);
        else if (code === "no-speech") fail("no_speech", generation);
        else if (code === "network") fail("network", generation);
        else fail("audio_capture", generation);
      };
      rec.onend = () => {
        if (activeContextRef.current?.generation !== generation) return;
        if (cancelledRef.current) return;
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        if (status === "error") return;
        finish(captured, generation);
      };
      recognitionRef.current = rec;
      cancelledRef.current = false;
      rec.start();
      safeSet(setStatus, "listening" as SpeechInputStatus);
      timeoutRef.current = setTimeout(() => {
        try {
          rec.stop();
        } catch {}
      }, maxDurationMs);
      return true;
    } catch {
      return false;
    }
  }, [maxDurationMs, fail, finish, safeSet, status]);

  const startRecorder = useCallback(async (generation: number, responseLanguage: string): Promise<void> => {
    if (!recorderSupported) {
      fail("unsupported", generation);
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err: any) {
      const name = err?.name || "";
      if (name === "NotAllowedError" || name === "SecurityError") fail("permission_denied", generation);
      else fail("audio_capture", generation);
      return;
    }
    streamRef.current = stream;
    const mime = pickRecorderMime();
    let recorder: MediaRecorder;
    try {
      recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    } catch {
      cleanupAudio();
      fail("unsupported", generation);
      return;
    }
    recorderRef.current = recorder;
    chunksRef.current = [];
    let recordedBytes = 0;
    recorder.ondataavailable = (e) => {
      if (activeContextRef.current?.generation !== generation) return;
      if (!e.data || e.data.size === 0) return;
      chunksRef.current.push(e.data);
      recordedBytes += e.data.size;
      if (recordedBytes >= MAX_RECORDED_BYTES && recorder.state === "recording") {
        try {
          recorder.stop();
        } catch {}
      }
    };
    recorder.onstop = async () => {
      if (activeContextRef.current?.generation !== generation) {
        cleanupAudio();
        return;
      }
      const captured = chunksRef.current;
      chunksRef.current = [];
      cleanupAudio();
      if (cancelledRef.current) return;
      if (captured.length === 0) {
        finish("", generation);
        return;
      }
        safeSet(setStatus, "finishing" as SpeechInputStatus);
      const blob = new Blob(captured, { type: recorder.mimeType || mime || "audio/webm" });
      try {
        const audio_base64 = await blobToBase64(blob);
        if (activeContextRef.current?.generation !== generation || cancelledRef.current) return;
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
          "x-aivo-capture-build": trimmedBuild,
        };
        if (authToken) headers["Authorization"] = `Bearer ${authToken}`;
        const controller = new AbortController();
        uploadAbortRef.current = controller;
        const res = await fetch("/api/ai/transcribe", {
          method: "POST",
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            audio_base64,
            mime_type: blob.type,
            session_id: activeContextRef.current?.sessionId,
            turn_id: activeContextRef.current?.turnId,
            capture_generation: generation,
            locale: responseLanguage,
            capture_build: trimmedBuild,
          }),
        });
        if (controller.signal.aborted || activeContextRef.current?.generation !== generation) return;
        uploadAbortRef.current = null;
        if (!res.ok) {
          // 401/403 are auth errors — keep them distinct so the UI can prompt
          // the learner to sign in again rather than retry the recording.
          if (res.status === 401 || res.status === 403) fail("permission_denied", generation);
          else fail("transcription_failed", generation);
          return;
        }
        if (cancelledRef.current || !mountedRef.current) return;
        const data = await res.json();
        if (cancelledRef.current || !mountedRef.current) return;
        finish(((data?.transcript as string) || "").trim(), generation);
      } catch {
        if (cancelledRef.current || !mountedRef.current) return;
        fail("transcription_failed", generation);
      }
    };
    cancelledRef.current = false;
    try {
      recorder.start();
      safeSet(setStatus, "listening" as SpeechInputStatus);
    } catch {
      cleanupAudio();
      fail("audio_capture", generation);
      return;
    }
    timeoutRef.current = setTimeout(() => {
      if (recorderRef.current && recorderRef.current.state === "recording") {
        try {
          recorderRef.current.stop();
        } catch {}
      }
    }, maxDurationMs);
  }, [cleanupAudio, fail, finish, maxDurationMs, recorderSupported, safeSet, authToken, trimmedBuild]);

  const start = useCallback(async () => {
    const responseLanguage = capturePolicy?.responseLanguage;
    if (
      status === "listening" ||
      status === "processing" ||
      status === "requesting_permission" ||
      status === "finishing" ||
      !isSupported ||
      !effectiveCaptureEnabled ||
      !sessionId ||
      !turnId ||
      capturePolicy?.allowed !== true ||
      !responseLanguage
    ) return;
    safeSet(setError, null as SpeechInputError | null);
    safeSet(setTranscript, "");
    cancelledRef.current = false;
    const generation = ++generationRef.current;
    activeContextRef.current = { generation, sessionId, turnId, responseLanguage };
    safeSet(setStatus, "requesting_permission" as SpeechInputStatus);
    if (startWebSpeech(generation, responseLanguage)) return;
    await startRecorder(generation, responseLanguage);
  }, [effectiveCaptureEnabled, isSupported, capturePolicy, sessionId, turnId, safeSet, startRecorder, startWebSpeech, status]);

  const finishCapture = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    safeSet(setStatus, "finishing" as SpeechInputStatus);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
    }
    if (recorderRef.current && recorderRef.current.state === "recording") {
      try {
        recorderRef.current.stop();
      } catch {}
    }
  }, [safeSet]);

  const cancel = useCallback(() => {
    if (!activeContextRef.current && !recognitionRef.current && !recorderRef.current) return;
    cancelledRef.current = true;
    generationRef.current += 1;
    activeContextRef.current = null;
    uploadAbortRef.current?.abort();
    uploadAbortRef.current = null;
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (recognitionRef.current) {
      recognitionRef.current.onresult = null;
      recognitionRef.current.onerror = null;
      recognitionRef.current.onend = null;
      try {
        recognitionRef.current.abort();
      } catch {}
      recognitionRef.current = null;
    }
    if (recorderRef.current) {
      recorderRef.current.ondataavailable = null;
      recorderRef.current.onstop = null;
    }
    cleanupAudio();
    safeSet(setStatus, "cancelled" as SpeechInputStatus);
  }, [cleanupAudio, safeSet]);

  const reset = useCallback(() => {
    cancel();
    safeSet(setStatus, "idle" as SpeechInputStatus);
    safeSet(setError, null as SpeechInputError | null);
    safeSet(setTranscript, "");
  }, [cancel, safeSet]);

  useEffect(() => {
    return () => cancel();
  }, [authToken, effectiveCaptureEnabled, sessionId, turnId, capturePolicy?.allowed, capturePolicy?.responseLanguage, cancel]);

  return { status, transcript, error, isSupported, start, finish: finishCapture, cancel, stop: finishCapture, reset };
}

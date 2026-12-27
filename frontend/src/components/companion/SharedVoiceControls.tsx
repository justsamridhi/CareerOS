import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Mic, Square, Volume2 } from "lucide-react";

export type VoicePhase =
  | "idle"
  | "recording"
  | "transcribing"
  | "generating_audio"
  | "playing"
  | "error";

export interface RecordedAudioPayload {
  audioBase64: string;
  mimeType: string;
  durationSeconds: number;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const base64 = result.includes(",") ? (result.split(",")[1] ?? "") : result;
      if (!base64) reject(new Error("Empty audio recording."));
      else resolve(base64);
    };
    reader.onerror = () => reject(new Error("Could not read recorded audio."));
    reader.readAsDataURL(blob);
  });
}

function formatSecs(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

interface VoiceRecordButtonProps {
  disabled?: boolean;
  maxSeconds?: number;
  label?: string;
  onTranscribe: (
    payload: RecordedAudioPayload,
  ) => Promise<{ ok: true; transcript: string; detectedLanguage?: string | null } | { ok: false; message: string }>;
  onResult: (transcript: string, detectedLanguage?: string | null) => void;
  onError: (message: string) => void;
  onPhaseChange?: (phase: VoicePhase) => void;
}

/**
 * Reusable push-to-talk recorder using browser MediaRecorder.
 * Keeps raw audio strictly in memory (never persists to localStorage).
 */
export function VoiceRecordButton({
  disabled = false,
  maxSeconds = 30,
  label = "Speak answer",
  onTranscribe,
  onResult,
  onError,
  onPhaseChange,
}: VoiceRecordButtonProps) {
  const [phase, setPhase] = useState<VoicePhase>("idle");
  const [seconds, setSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);

  const updatePhase = useCallback(
    (next: VoicePhase) => {
      setPhase(next);
      onPhaseChange?.(next);
    },
    [onPhaseChange],
  );

  const cleanup = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
    chunksRef.current = [];
    setSeconds(0);
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const handleToggle = async () => {
    if (phase === "transcribing") return;
    if (phase === "recording" && recorderRef.current) {
      recorderRef.current.stop();
      return;
    }

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      updatePhase("error");
      onError("Microphone recording is unavailable in this browser. You can type instead.");
      return;
    }
    if (typeof MediaRecorder === "undefined") {
      updatePhase("error");
      onError("Audio recording is not supported in this browser. You can type instead.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : MediaRecorder.isTypeSupported("audio/ogg")
          ? "audio/ogg"
          : "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      startRef.current = Date.now();
      setSeconds(0);
      updatePhase("recording");

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        const elapsed = (Date.now() - startRef.current) / 1000;
        const blobType = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: blobType });
        cleanup();

        if (blob.size < 64) {
          updatePhase("error");
          onError("Recording was too short. Please speak clearly and try again.");
          return;
        }
        if (blob.size > 5.5 * 1024 * 1024) {
          updatePhase("error");
          onError("Recording is too large. Please keep clips under 30 seconds.");
          return;
        }

        updatePhase("transcribing");
        try {
          const audioBase64 = await blobToBase64(blob);
          const res = await onTranscribe({
            audioBase64,
            mimeType: blobType,
            durationSeconds: Math.min(maxSeconds, Math.max(0.5, elapsed)),
          });
          if (!res.ok) {
            updatePhase("error");
            onError(res.message);
            return;
          }
          updatePhase("idle");
          onResult(res.transcript, res.detectedLanguage);
        } catch (err) {
          updatePhase("error");
          onError(err instanceof Error ? err.message : "Could not process audio.");
        }
      };

      recorder.start();
      timerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startRef.current) / 1000);
        setSeconds(elapsed);
        if (elapsed >= maxSeconds && recorderRef.current?.state === "recording") {
          recorderRef.current.stop();
        }
      }, 250);
    } catch {
      cleanup();
      updatePhase("error");
      onError("Microphone permission was denied. Allow mic access or type your answer.");
    }
  };

  return (
    <button
      type="button"
      disabled={disabled || phase === "transcribing"}
      onClick={() => void handleToggle()}
      aria-label={
        phase === "recording"
          ? "Stop recording"
          : phase === "transcribing"
            ? "Transcribing speech"
            : label
      }
      className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-[#2E6F9E] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-55 ${
        phase === "recording"
          ? "bg-[#B42318] text-white"
          : "bg-[#DCEBF5] text-[#0B2545] hover:bg-[#2E6F9E] hover:text-white"
      }`}
    >
      {phase === "transcribing" ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : phase === "recording" ? (
        <Square className="h-3.5 w-3.5 fill-current" />
      ) : (
        <Mic className="h-3.5 w-3.5" />
      )}
      <span>
        {phase === "recording"
          ? `Stop (${formatSecs(seconds)})`
          : phase === "transcribing"
            ? "Transcribing..."
            : label}
      </span>
    </button>
  );
}

interface VoiceSpeakButtonProps {
  disabled?: boolean;
  label?: string;
  onSpeak: () => Promise<
    { ok: true; audioBase64: string; contentType: string } | { ok: false; message: string }
  >;
  onError: (message: string) => void;
  onPhaseChange?: (phase: VoicePhase) => void;
}

/**
 * Reusable opt-in TTS playback button with explicit generating/playing/stop states.
 */
export function VoiceSpeakButton({
  disabled = false,
  label = "Listen",
  onSpeak,
  onError,
  onPhaseChange,
}: VoiceSpeakButtonProps) {
  const [phase, setPhase] = useState<VoicePhase>("idle");
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stop = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setPhase("idle");
    onPhaseChange?.("idle");
  }, [onPhaseChange]);

  useEffect(() => stop, [stop]);

  const handleClick = async () => {
    if (phase === "generating_audio") return;
    if (phase === "playing") {
      stop();
      return;
    }

    setPhase("generating_audio");
    onPhaseChange?.("generating_audio");
    const res = await onSpeak();
    if (!res.ok) {
      setPhase("error");
      onPhaseChange?.("error");
      onError(res.message);
      return;
    }

    try {
      const audio = new Audio(`data:${res.contentType};base64,${res.audioBase64}`);
      audioRef.current = audio;
      setPhase("playing");
      onPhaseChange?.("playing");
      audio.onended = () => stop();
      audio.onerror = () => {
        stop();
        onError("Could not play audio in your browser.");
      };
      await audio.play();
    } catch {
      stop();
      onError("Could not start audio playback. Please try again.");
    }
  };

  return (
    <button
      type="button"
      disabled={disabled || phase === "generating_audio"}
      onClick={() => void handleClick()}
      aria-label={
        phase === "playing"
          ? "Stop audio playback"
          : phase === "generating_audio"
            ? "Generating audio"
            : label
      }
      className="inline-flex items-center gap-1 rounded-full border border-[#2E6F9E]/25 bg-white px-3 py-1 text-xs font-semibold text-[#2E6F9E] hover:bg-[#DCEBF5]/45 focus-visible:ring-2 focus-visible:ring-[#2E6F9E] focus-visible:outline-none disabled:opacity-50"
    >
      {phase === "generating_audio" ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : phase === "playing" ? (
        <Square className="h-3 w-3 fill-current" />
      ) : (
        <Volume2 className="h-3.5 w-3.5" />
      )}
      <span>
        {phase === "generating_audio"
          ? "Generating..."
          : phase === "playing"
            ? "Stop"
            : label}
      </span>
    </button>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Download,
  Mic,
  Pause,
  Play,
  Square,
  Subtitles,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { uploadFileToCloudinary } from "@/lib/upload-client";
import {
  clampPrompterOpacity,
  clampPrompterSpeed,
  computeScrollDeltaPx,
  PROMPTER_MAX_OPACITY,
  PROMPTER_MAX_SPEED,
  PROMPTER_MIN_OPACITY,
  PROMPTER_MIN_SPEED,
} from "@/lib/teleprompter";

export interface SubtitleSegment {
  startSec: number;
  endSec: number;
  text: string;
}

interface VoiceStudioProps {
  projectId: string;
  scriptText: string;
  voiceoverUrl: string;
  musicUrl: string;
  musicVolume: number;
  language: "hi" | "hinglish" | "en";
  onChange: (patch: {
    voiceoverUrl?: string;
    musicUrl?: string;
    musicVolume?: number;
    subtitles?: SubtitleSegment[];
    burnInSubtitles?: boolean;
  }) => void;
}

function formatSrtTime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.round((sec - Math.floor(sec)) * 1000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  return candidates.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

export function VoiceStudio({
  projectId,
  scriptText,
  voiceoverUrl,
  musicUrl,
  musicVolume,
  language,
  onChange,
}: VoiceStudioProps) {
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [selectedMic, setSelectedMic] = useState("");
  const [countdown, setCountdown] = useState<number | null>(null);
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [level, setLevel] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);

  // Teleprompter state
  const [prompterSpeed, setPrompterSpeed] = useState(2);
  const [prompterFont, setPrompterFont] = useState(18);
  const [prompterOpacity, setPrompterOpacity] = useState(65);
  const [prompterRunning, setPrompterRunning] = useState(false);
  const prompterRef = useRef<HTMLDivElement | null>(null);
  const scrollPosRef = useRef<number>(0);

  // Subtitles state
  const [segments, setSegments] = useState<SubtitleSegment[]>([]);
  const [burnIn, setBurnIn] = useState(true);
  const [humanReviewed, setHumanReviewed] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const rafRef = useRef<number | null>(null);

  const { data: musicData } = useQuery<{
    tracks: Array<{ id: string; title: string; audioUrl: string; licenseSource: string }>;
  }>({
    queryKey: ["music-tracks"],
    queryFn: async () => {
      const res = await fetch("/api/music");
      if (!res.ok) return { tracks: [] };
      return res.json();
    },
  });

  useEffect(() => {
    navigator.mediaDevices
      ?.enumerateDevices()
      .then((devs) => {
        const audioIns = devs.filter((d) => d.kind === "audioinput");
        setMics(audioIns);
        if (audioIns[0]) setSelectedMic(audioIns[0].deviceId);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      audioCtxRef.current?.close().catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!prompterRunning || prompterSpeed <= 0) return;
    const el = prompterRef.current;
    if (!el) return;
    scrollPosRef.current = el.scrollTop;
    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const target = prompterRef.current;
      if (!target) return;
      const dt = now - lastTime;
      lastTime = now;
      const delta = computeScrollDeltaPx(prompterSpeed, dt);
      if (delta > 0) {
        const maxScroll = Math.max(0, target.scrollHeight - target.clientHeight);
        if (scrollPosRef.current >= maxScroll - 0.5 && maxScroll > 0) {
          setPrompterRunning(false);
          return;
        }
        scrollPosRef.current = Math.min(maxScroll, scrollPosRef.current + delta);
        target.scrollTop = scrollPosRef.current;
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [prompterRunning, prompterSpeed]);

  const startRecordingFlow = async () => {
    setRecordError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setRecordError("Audio recording is not supported in this browser.");
      return;
    }

    setCountdown(3);
    for (let c = 3; c >= 1; c--) {
      setCountdown(c);
      await new Promise((r) => setTimeout(r, 750));
    }
    setCountdown(null);

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: selectedMic ? { deviceId: { exact: selectedMic } } : true,
      });
    } catch {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (err) {
        setRecordError(
          err instanceof Error
            ? `Microphone access failed: ${err.message}`
            : "Microphone permission denied or no microphone found."
        );
        return;
      }
    }
    streamRef.current = stream;

    // Live audio level meter
    let ctx: AudioContext | null = null;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const buf = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(buf);
          const avg = buf.reduce((a, b) => a + b, 0) / buf.length;
          setLevel(Math.min(100, Math.round((avg / 128) * 100)));
          rafRef.current = requestAnimationFrame(tick);
        };
        tick();
      }
    } catch {
      // Meter is optional; continue recording even if AudioContext fails
    }

    const mimeType = pickSupportedAudioMimeType();
    let rec: MediaRecorder;
    try {
      rec = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
    } catch {
      try {
        rec = new MediaRecorder(stream);
      } catch (err) {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        ctx?.close().catch(() => {});
        audioCtxRef.current = null;
        setRecordError(
          err instanceof Error
            ? `Could not start voiceover recorder: ${err.message}`
            : "Could not start voiceover recorder."
        );
        return;
      }
    }

    chunksRef.current = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    rec.onerror = () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      setLevel(0);
      stream.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      ctx?.close().catch(() => {});
      audioCtxRef.current = null;
      setRecording(false);
      setPaused(false);
      setRecordError("Voiceover recording failed. Please try again.");
    };
    rec.onstop = async () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      setLevel(0);
      stream.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      await ctx?.close().catch(() => {});
      audioCtxRef.current = null;

      const actualMime = rec.mimeType || mimeType || "audio/webm";
      const ext = actualMime.includes("mp4")
        ? "m4a"
        : actualMime.includes("ogg")
          ? "ogg"
          : "webm";
      const blob = new Blob(chunksRef.current, { type: actualMime });
      if (blob.size === 0) {
        setRecordError("Recorded audio was empty. Please try again.");
        return;
      }
      const file = new File([blob], `voiceover-${Date.now()}.${ext}`, {
        type: actualMime,
      });
      setUploading(true);
      try {
        const uploaded = await uploadFileToCloudinary({ file });
        onChange({ voiceoverUrl: uploaded.originalUrl });
      } catch (err) {
        const localUrl = URL.createObjectURL(blob);
        onChange({ voiceoverUrl: localUrl });
        setRecordError(
          err instanceof Error
            ? `Cloud upload failed (${err.message}). Local preview loaded.`
            : "Cloud upload failed. Local preview loaded."
        );
      } finally {
        setUploading(false);
      }
    };

    try {
      recorderRef.current = rec;
      rec.start(250);
      setRecording(true);
      setPaused(false);
    } catch (err) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      stream.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      ctx?.close().catch(() => {});
      audioCtxRef.current = null;
      setRecordError(
        err instanceof Error ? err.message : "Could not start recording."
      );
    }
  };

  const stopRecording = () => {
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") {
      rec.stop();
    }
    setRecording(false);
    setPaused(false);
  };

  const togglePause = () => {
    const rec = recorderRef.current;
    if (!rec) return;
    if (paused && rec.state === "paused") {
      rec.resume();
      setPaused(false);
    } else if (!paused && rec.state === "recording") {
      rec.pause();
      setPaused(true);
    }
  };

  const transcribeMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/ai/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          audioUrl: voiceoverUrl,
          language,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Transcription failed");
      return json.subtitle.segments as SubtitleSegment[];
    },
    onSuccess: (segs) => {
      setSegments(segs);
      onChange({ subtitles: segs, burnInSubtitles: burnIn });
    },
  });

  const saveSubtitlesMutation = useMutation({
    mutationFn: async () => {
      await fetch("/api/subtitles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          segments,
          burnIn,
          humanReviewed,
        }),
      });
      onChange({ subtitles: segments, burnInSubtitles: burnIn });
    },
  });

  const downloadSrt = () => {
    const srt = segments
      .map(
        (s, idx) =>
          `${idx + 1}\n${formatSrtTime(s.startSec)} --> ${formatSrtTime(s.endSec)}\n${s.text}\n`
      )
      .join("\n");
    const blob = new Blob([srt], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `goonj-subtitles-${projectId.slice(0, 6)}.srt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Teleprompter */}
      <div className="rounded-lg border border-border bg-slate-950 text-slate-100 p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-accent">Teleprompter</span>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setPrompterRunning(!prompterRunning)}
            >
              {prompterRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              {prompterRunning ? "Pause" : "Scroll"}
            </Button>
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="outline"
                className="h-7 px-2"
                onClick={() => setPrompterSpeed((s) => clampPrompterSpeed(s - 1))}
                title="Decrease scroll speed"
              >
                -
              </Button>
              <input
                type="range"
                min={PROMPTER_MIN_SPEED}
                max={PROMPTER_MAX_SPEED}
                step={1}
                value={prompterSpeed}
                onChange={(e) =>
                  setPrompterSpeed(clampPrompterSpeed(Number(e.target.value)))
                }
                aria-label="Teleprompter speed (0-20)"
                className="w-20 accent-amber-400"
              />
              <span className="w-6 text-center font-mono text-[11px] font-bold text-amber-300">
                {prompterSpeed}
              </span>
              <Button
                size="sm"
                variant="outline"
                className="h-7 px-2"
                onClick={() => setPrompterSpeed((s) => clampPrompterSpeed(s + 1))}
                title="Increase scroll speed"
              >
                +
              </Button>
            </div>
            <label className="inline-flex items-center gap-1 text-[11px] text-slate-300">
              <span>Opacity</span>
              <input
                type="range"
                min={PROMPTER_MIN_OPACITY}
                max={PROMPTER_MAX_OPACITY}
                step={5}
                value={prompterOpacity}
                onChange={(e) =>
                  setPrompterOpacity(clampPrompterOpacity(Number(e.target.value)))
                }
                className="w-16 accent-sky-400"
              />
              <span className="w-8 font-mono">{prompterOpacity}%</span>
            </label>
            <Input
              type="number"
              className="w-14 h-7 text-xs bg-slate-900 text-white"
              min={14}
              max={34}
              value={prompterFont}
              onChange={(e) => setPrompterFont(Number(e.target.value) || 18)}
              title="Font size"
            />
          </div>
        </div>
        <div
          ref={prompterRef}
          onScroll={(e) => {
            const top = e.currentTarget.scrollTop;
            if (Math.abs(top - scrollPosRef.current) > 4) {
              scrollPosRef.current = top;
            }
          }}
          className="h-36 overflow-y-auto rounded p-3 text-center whitespace-pre-wrap leading-relaxed text-white"
          style={{
            fontSize: prompterFont,
            backgroundColor: `rgba(0, 0, 0, ${prompterOpacity / 100})`,
            textShadow: "0 1px 4px rgba(0, 0, 0, 0.9)",
          }}
        >
          {scriptText || "Generate or enter an anchor script in Step 4."}
        </div>
      </div>

      {/* Mic & Voice Recorder */}
      <div className="space-y-2 rounded-lg border border-border p-3">
        <Label>Voiceover Recorder</Label>
        {mics.length > 0 && (
          <select
            className="flex h-9 w-full rounded-lg border border-border bg-card px-2 text-xs"
            value={selectedMic}
            onChange={(e) => setSelectedMic(e.target.value)}
          >
            {mics.map((m, idx) => (
              <option key={m.deviceId || idx} value={m.deviceId}>
                {m.label || `Microphone ${idx + 1}`}
              </option>
            ))}
          </select>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {!recording ? (
            <Button
              size="sm"
              variant="accent"
              disabled={countdown !== null || uploading}
              onClick={() => void startRecordingFlow()}
            >
              <Mic className="h-3.5 w-3.5" />
              {countdown !== null
                ? `Starting in ${countdown}...`
                : uploading
                  ? "Uploading..."
                  : "Record Voiceover"}
            </Button>
          ) : (
            <>
              <Button size="sm" variant="outline" onClick={togglePause}>
                {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                {paused ? "Resume" : "Pause"}
              </Button>
              <Button size="sm" variant="destructive" onClick={stopRecording}>
                <Square className="h-3.5 w-3.5" />
                Stop & Upload
              </Button>
            </>
          )}

          <label className="inline-flex items-center gap-1 cursor-pointer rounded-md border border-border px-2.5 py-1.5 hover:bg-muted">
            <Upload className="h-3.5 w-3.5" />
            <span>Upload Audio</span>
            <input
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setUploading(true);
                try {
                  const res = await uploadFileToCloudinary({ file: f });
                  onChange({ voiceoverUrl: res.originalUrl });
                } finally {
                  setUploading(false);
                }
              }}
            />
          </label>
        </div>

        {recording && (
          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all"
              style={{ width: `${level}%` }}
            />
          </div>
        )}

        {recordError && (
          <p className="text-[11px] font-medium text-rose-400">{recordError}</p>
        )}

        {voiceoverUrl && (
          <audio controls src={voiceoverUrl} className="w-full h-8 mt-1" />
        )}
      </div>

      {/* Background Music */}
      <div className="space-y-2 rounded-lg border border-border p-3">
        <Label>Background Music (Licensed Library)</Label>
        <select
          className="flex h-9 w-full rounded-lg border border-border bg-card px-2 text-xs"
          value={musicUrl}
          onChange={(e) => onChange({ musicUrl: e.target.value })}
        >
          <option value="">-- No Background Music --</option>
          {(musicData?.tracks ?? []).map((t) => (
            <option key={t.id} value={t.audioUrl}>
              {t.title} ({t.licenseSource})
            </option>
          ))}
        </select>
        <div className="flex items-center gap-2">
          <span>Music Volume: {Math.round(musicVolume * 100)}%</span>
          <input
            type="range"
            min={0}
            max={0.6}
            step={0.05}
            value={musicVolume}
            onChange={(e) => onChange({ musicVolume: Number(e.target.value) })}
          />
        </div>
      </div>

      {/* Subtitles & Whisper STT */}
      <div className="space-y-2 rounded-lg border border-border p-3">
        <div className="flex items-center justify-between gap-2">
          <Label>Subtitles (Groq Whisper)</Label>
          <div className="flex gap-1.5">
            <Button
              size="sm"
              variant="outline"
              disabled={!voiceoverUrl || transcribeMutation.isPending}
              onClick={() => transcribeMutation.mutate()}
            >
              <Subtitles className="h-3.5 w-3.5" />
              {transcribeMutation.isPending ? "Transcribing..." : "Transcribe"}
            </Button>
            {segments.length > 0 && (
              <Button size="sm" variant="outline" onClick={downloadSrt}>
                <Download className="h-3.5 w-3.5" />
                SRT
              </Button>
            )}
          </div>
        </div>

        {segments.length > 0 && (
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {segments.map((seg, idx) => (
              <div key={idx} className="flex gap-1.5 items-center">
                <span className="font-mono text-[10px] text-muted-foreground w-16 shrink-0">
                  {seg.startSec}s-{seg.endSec}s
                </span>
                <Input
                  value={seg.text}
                  onChange={(e) => {
                    const copy = [...segments];
                    copy[idx] = { ...seg, text: e.target.value };
                    setSegments(copy);
                  }}
                />
              </div>
            ))}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={burnIn}
                  onChange={(e) => setBurnIn(e.target.checked)}
                />
                Burn-in
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={humanReviewed}
                  onChange={(e) => setHumanReviewed(e.target.checked)}
                />
                Human Reviewed
              </label>
              <Button
                size="sm"
                variant="default"
                onClick={() => saveSubtitlesMutation.mutate()}
              >
                Save Subtitles
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

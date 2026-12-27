"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Film,
  Pause,
  Play,
  RefreshCw,
  Share2,
  SlidersHorizontal,
  Square,
  SwitchCamera,
  Video,
} from "lucide-react";
import {
  clampPrompterOpacity,
  clampPrompterSpeed,
  computeScrollDeltaPx,
  PROMPTER_MAX_OPACITY,
  PROMPTER_MAX_SPEED,
  PROMPTER_MIN_OPACITY,
  PROMPTER_MIN_SPEED,
} from "@/lib/teleprompter";
import { uploadVideoToR2 } from "@/lib/upload-client";
import {
  buildCloudinaryProxyUrl,
  recomputeProjectDuration,
} from "@/lib/video-timeline/ops";
import { buildStarterVideoProject } from "@/lib/video-timeline/presets";
import { getVideoDimensions } from "@/lib/video-timeline/types";

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4;codecs=avc1,mp4a.40.2",
    "video/mp4",
  ];
  return candidates.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

export function RecordStudio() {
  const router = useRouter();
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordSegmentStartRef = useRef<number | null>(null);
  const accumulatedMsRef = useRef<number>(0);

  const [facingMode, setFacingMode] = useState<"environment" | "user">(
    "environment"
  );
  const [mode, setMode] = useState<"byte" | "video">("byte");
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [recordingState, setRecordingState] = useState<
    "idle" | "recording" | "paused"
  >("idle");
  const [elapsedSec, setElapsedSec] = useState(0);

  const [recordedFile, setRecordedFile] = useState<File | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedDurationSec, setRecordedDurationSec] = useState<number>(0);

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [sendingToEditor, setSendingToEditor] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);

  // Teleprompter state
  const [showPrompter, setShowPrompter] = useState(true);
  const [editingPrompter, setEditingPrompter] = useState(false);
  const [prompterText, setPrompterText] = useState(
    "Namaskar, aap dekh rahe hain Goonj News. Aaj ki mukhya khabar..."
  );
  const [prompterRunning, setPrompterRunning] = useState(false);
  const [prompterSpeed, setPrompterSpeed] = useState(2);
  const [prompterFont, setPrompterFont] = useState(22);
  const [prompterOpacity, setPrompterOpacity] = useState(15);
  const [controlsOpen, setControlsOpen] = useState(false);
  const prompterRef = useRef<HTMLDivElement | null>(null);
  const scrollPosRef = useRef<number>(0);
  const swipeStartXRef = useRef<number | null>(null);

  useEffect(() => {
    if (!prompterRunning || editingPrompter || prompterSpeed <= 0) return;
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
  }, [prompterRunning, prompterSpeed, editingPrompter]);

  const stopStream = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(
    async (facing: "environment" | "user") => {
      stopStream();
      setCameraError(null);
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setCameraError(
          "Live browser camera preview is unavailable here. Use the Phone Camera buttons below."
        );
        return;
      }
      let stream: MediaStream;
      let audioUnavailable = false;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing } },
          audio: true,
        });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: facing } },
            audio: false,
          });
          audioUnavailable = true;
        } catch {
          setCameraError(
            "Camera permission denied or no camera found. Allow camera access or use the Phone Camera buttons below."
          );
          return;
        }
      }
      streamRef.current = stream;
      if (videoPreviewRef.current) {
        videoPreviewRef.current.srcObject = stream;
        await videoPreviewRef.current.play().catch(() => undefined);
      }
      setCameraReady(true);
      if (audioUnavailable) {
        setStatusMsg("Microphone unavailable — recording video without audio.");
      }
    },
    [stopStream]
  );

  useEffect(() => {
    if (recordedUrl) return;
    let cancelled = false;
    async function initCamera() {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        if (!cancelled) {
          setCameraError(
            "Live browser camera preview is unavailable here. Use the Phone Camera buttons below."
          );
        }
        return;
      }
      let stream: MediaStream;
      let audioUnavailable = false;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode } },
          audio: true,
        });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: facingMode } },
            audio: false,
          });
          audioUnavailable = true;
        } catch {
          if (!cancelled) {
            setCameraReady(false);
            setCameraError(
              "Camera permission denied or no camera found. Allow camera access or use the Phone Camera buttons below."
            );
          }
          return;
        }
      }
      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      if (videoPreviewRef.current) {
        videoPreviewRef.current.srcObject = stream;
        await videoPreviewRef.current.play().catch(() => undefined);
      }
      setCameraError(null);
      setCameraReady(true);
      if (audioUnavailable && !cancelled) {
        setStatusMsg("Microphone unavailable — recording video without audio.");
      }
    }
    initCamera();
    return () => {
      cancelled = true;
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [facingMode, recordedUrl]);

  useEffect(() => {
    return () => {
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  const clearRecording = () => {
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    setRecordedFile(null);
    setRecordedUrl(null);
    setRecordedDurationSec(0);
    setElapsedSec(0);
    setStatusMsg(null);
  };

  const acceptExternalFile = (file: File) => {
    clearRecording();
    const url = URL.createObjectURL(file);
    setRecordedFile(file);
    setRecordedUrl(url);
    setStatusMsg(`Recorded "${file.name}" — save to device or open in editor.`);
  };

  const triggerDownload = (file: File) => {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    setStatusMsg(
      `Saved "${file.name}" to your device Downloads / Gallery folder.`
    );
  };

  const shareToGallery = async (file: File) => {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function" &&
      navigator.canShare?.({ files: [file] })
    ) {
      try {
        await navigator.share({
          files: [file],
          title: file.name,
        });
        setStatusMsg("Shared / saved to device gallery.");
        return;
      } catch {
        // Fall back to direct download if share is dismissed
      }
    }
    triggerDownload(file);
  };

  const startRecording = () => {
    const stream = streamRef.current;
    if (!stream || recordingState !== "idle") return;
    if (typeof MediaRecorder === "undefined") {
      setStatusMsg("Recording is not supported in this browser.");
      return;
    }
    chunksRef.current = [];
    setElapsedSec(0);
    setStatusMsg(null);
    accumulatedMsRef.current = 0;
    recordSegmentStartRef.current = Date.now();
    const mimeType = pickSupportedMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
    } catch {
      try {
        recorder = new MediaRecorder(stream);
      } catch (err) {
        setStatusMsg(
          err instanceof Error
            ? `Could not start recording: ${err.message}`
            : "Could not start recording on this device."
        );
        return;
      }
    }

    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunksRef.current.push(ev.data);
    };
    recorder.onerror = () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      recordSegmentStartRef.current = null;
      setRecordingState("idle");
      setPrompterRunning(false);
      setStatusMsg("Recording error occurred. Please try again.");
    };
    recorder.onstop = () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (recordSegmentStartRef.current !== null) {
        accumulatedMsRef.current += Date.now() - recordSegmentStartRef.current;
        recordSegmentStartRef.current = null;
      }
      const totalSec = Math.max(1, Math.round(accumulatedMsRef.current / 1000));
      setRecordedDurationSec(totalSec);

      const actualMime = recorder.mimeType || mimeType || "video/webm";
      const ext = actualMime.includes("mp4") ? "mp4" : "webm";
      const blob = new Blob(chunksRef.current, { type: actualMime });
      if (blob.size === 0) {
        setRecordingState("idle");
        setStatusMsg("Recording was empty. Please record for at least 1 second.");
        return;
      }
      const file = new File(
        [blob],
        `goonj-${mode}-${Date.now()}.${ext}`,
        { type: actualMime }
      );
      const url = URL.createObjectURL(file);
      setRecordedFile(file);
      setRecordedUrl(url);
      setRecordingState("idle");
      triggerDownload(file);
    };

    try {
      recorderRef.current = recorder;
      recorder.start(250);
      setRecordingState("recording");
      timerRef.current = setInterval(() => {
        setElapsedSec((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      recordSegmentStartRef.current = null;
      setStatusMsg(
        err instanceof Error
          ? `Could not start recording: ${err.message}`
          : "Could not start recording."
      );
    }
  };

  const togglePauseRecording = () => {
    const rec = recorderRef.current;
    if (!rec) return;
    if (recordingState === "recording" && rec.state === "recording") {
      rec.pause();
      if (recordSegmentStartRef.current !== null) {
        accumulatedMsRef.current += Date.now() - recordSegmentStartRef.current;
        recordSegmentStartRef.current = null;
      }
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setRecordingState("paused");
    } else if (recordingState === "paused" && rec.state === "paused") {
      rec.resume();
      recordSegmentStartRef.current = Date.now();
      timerRef.current = setInterval(() => {
        setElapsedSec((prev) => prev + 1);
      }, 1000);
      setRecordingState("recording");
    }
  };

  const stopRecording = () => {
    const rec = recorderRef.current;
    if (!rec || rec.state === "inactive") return;
    rec.stop();
  };

  const openInVideoEditor = async () => {
    if (!recordedFile) return;
    setSendingToEditor(true);
    setUploadPct(0);
    setStatusMsg("Uploading recording to Video Editor...");
    try {
      const uploaded = await uploadVideoToR2({
        file: recordedFile,
        onProgress: (pct) => setUploadPct(pct),
      });

      const projRes = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: `${mode === "byte" ? "Byte" : "Video"} ${new Date().toLocaleTimeString()}`,
        }),
      });
      const projData = (await projRes.json()) as {
        project?: { id: string };
        id?: string;
        error?: string;
      };
      const legacyProjectId = projData.project?.id ?? projData.id;
      if (!projRes.ok || !legacyProjectId) {
        throw new Error(projData.error || "Could not create project");
      }

      const ratio = "9:16" as const;
      const dims = getVideoDimensions(ratio);
      const base = buildStarterVideoProject({
        ratio,
        title: recordedFile.name.replace(/\.[^.]+$/, ""),
      });
      const dur = Math.min(
        600,
        Math.max(
          1,
          uploaded.durationSec ?? (recordedDurationSec || elapsedSec || 5)
        )
      );
      const initialProject = recomputeProjectDuration({
        ...base,
        meta: {
          ...base.meta,
          title: recordedFile.name.replace(/\.[^.]+$/, ""),
          tickerText: "",
          location: "",
        },
        clips: [
          {
            id: `clip-${Date.now().toString(36)}`,
            trackId: "track-video",
            kind: "video",
            name: recordedFile.name.slice(0, 24),
            startSec: 0,
            durationSec: Number(dur.toFixed(2)),
            sourceUrl: uploaded.secureUrl,
            proxyUrl: buildCloudinaryProxyUrl(uploaded.secureUrl, 720),
            cloudinaryPublicId: uploaded.publicId,
            trimInSec: 0,
            trimOutSec: 0,
            speed: 1,
            volume: 1,
            fadeInSec: 0,
            fadeOutSec: 0,
            autoDucking: false,
            fitMode: "fill",
            focalPoint: { x: 0.5, y: 0.5 },
            transform: {
              x: 0,
              y: 0,
              width: dims.width,
              height: dims.height,
              scale: 1,
              rotation: 0,
              opacity: 1,
            },
            keyframes: [],
            transitionIn: "none",
            transitionOut: "none",
            text: "",
            fontFamily: "Noto Sans Devanagari",
            fontSize: 36,
            fill: "#FFFFFF",
            bgColor: "",
            align: "left",
            textAnimation: "none",
            mediaLabel: "none",
            blurRadius: 18,
            locked: false,
            hidden: false,
          },
        ],
      });

      const vpRes = await fetch("/api/video-projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          legacyProjectId,
          ratio,
          json: initialProject,
        }),
      });
      if (!vpRes.ok) throw new Error("Failed to save timeline project");

      router.push(`/editor/${legacyProjectId}/timeline`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Upload failed");
      setSendingToEditor(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      {/* Full-Screen Camera / Playback Stage */}
      <div className="relative flex-1 w-full overflow-hidden bg-black">
        {recordedUrl ? (
          <video
            src={recordedUrl}
            controls
            playsInline
            className="h-full w-full object-contain"
          />
        ) : (
          <>
            <video
              ref={videoPreviewRef}
              muted
              playsInline
              autoPlay
              className={`h-full w-full object-cover ${
                facingMode === "user" ? "scale-x-[-1]" : ""
              }`}
            />
            {!cameraReady && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/90 p-6 text-center">
                <Camera className="h-10 w-10 text-rose-400" />
                <p className="max-w-md text-sm text-slate-300">
                  {cameraError || "Starting camera preview..."}
                </p>
                <button
                  type="button"
                  onClick={() => startCamera(facingMode)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold hover:bg-slate-700"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry Camera
                </button>
              </div>
            )}
          </>
        )}

        {/* Minimal Floating Top Bar */}
        <div className="pointer-events-none absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2">
            {recordingState !== "idle" ? (
              <div className="inline-flex items-center gap-2 rounded-full bg-rose-600/90 px-3 py-1.5 text-xs font-bold text-white shadow backdrop-blur">
                <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
                {recordingState === "paused" ? "PAUSED" : "REC"}{" "}
                {formatClock(elapsedSec)}
              </div>
            ) : (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-medium text-white backdrop-blur hover:bg-black/80"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </Link>
            )}
          </div>

          {!recordedUrl && recordingState === "idle" && (
            <div className="pointer-events-auto flex items-center gap-1 rounded-full bg-black/60 p-1 text-[11px] backdrop-blur">
              <button
                type="button"
                onClick={() => setMode("byte")}
                className={`rounded-full px-2.5 py-1 font-semibold ${
                  mode === "byte"
                    ? "bg-rose-600 text-white"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                Byte
              </button>
              <button
                type="button"
                onClick={() => setMode("video")}
                className={`rounded-full px-2.5 py-1 font-semibold ${
                  mode === "video"
                    ? "bg-blue-600 text-white"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                Full Video
              </button>
            </div>
          )}

          <div className="pointer-events-auto flex items-center gap-2">
            {!recordedUrl && cameraReady && recordingState === "idle" && (
              <button
                type="button"
                onClick={() =>
                  setFacingMode((f) =>
                    f === "environment" ? "user" : "environment"
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-medium text-white backdrop-blur hover:bg-black/80"
              >
                <SwitchCamera className="h-4 w-4" />
                {facingMode === "environment" ? "Back" : "Front"}
              </button>
            )}
          </div>
        </div>

        {/* Status Toast */}
        {statusMsg && (
          <div className="pointer-events-none absolute top-14 left-3 right-3 z-20 flex justify-center">
            <div className="rounded-full bg-black/75 px-3.5 py-1.5 text-center text-xs font-medium text-sky-200 backdrop-blur">
              {statusMsg}
            </div>
          </div>
        )}

        {/* Full-Screen Transparent Teleprompter Overlay */}
        {!recordedUrl && showPrompter && (
          <div
            className="absolute inset-0 z-10 flex flex-col items-center justify-center px-4 pt-14 pb-8 sm:px-10 transition-colors"
            style={{
              backgroundColor: `rgba(0, 0, 0, ${prompterOpacity / 100})`,
            }}
          >
            {editingPrompter ? (
              <div className="z-20 flex w-full max-w-2xl flex-col items-center gap-2 rounded-2xl border border-white/20 bg-black/75 p-3 backdrop-blur-md">
                <div className="flex w-full items-center justify-between text-xs">
                  <span className="font-semibold text-amber-300">
                    Edit Anchor Script
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingPrompter(false)}
                    className="rounded-lg bg-emerald-600 px-3 py-1 font-semibold text-white hover:bg-emerald-500"
                  >
                    Done
                  </button>
                </div>
                <textarea
                  rows={6}
                  value={prompterText}
                  onChange={(e) => setPrompterText(e.target.value)}
                  placeholder="Yahan apni anchor script likhein ya paste karein..."
                  className="w-full rounded-xl border border-white/20 bg-black/50 p-3 text-center text-sm text-white placeholder:text-slate-400 focus:outline-none"
                />
              </div>
            ) : (
              <div
                ref={prompterRef}
                onScroll={(e) => {
                  const top = e.currentTarget.scrollTop;
                  if (Math.abs(top - scrollPosRef.current) > 4) {
                    scrollPosRef.current = top;
                  }
                }}
                className="h-full w-full max-w-2xl overflow-y-auto overscroll-contain px-2 py-[22vh] text-center whitespace-pre-wrap font-medium leading-relaxed text-white"
                style={{
                  fontSize: prompterFont,
                  textShadow: "0 2px 8px rgba(0, 0, 0, 0.95)",
                }}
              >
                {prompterText ||
                  "Script khali hai — right side controls open karke Edit par tap karein."}
              </div>
            )}
          </div>
        )}

        {/* Right-Middle Swipe-Left Controls Dock (avoids bottom mobile navigation overlap) */}
        {!recordedUrl ? (
          <div
            className="absolute right-0 top-1/2 z-30 flex -translate-y-1/2 items-center"
            onPointerDown={(e) => {
              swipeStartXRef.current = e.clientX;
            }}
            onPointerUp={(e) => {
              if (swipeStartXRef.current === null) return;
              const dx = e.clientX - swipeStartXRef.current;
              swipeStartXRef.current = null;
              if (dx < -28) setControlsOpen(true);
              else if (dx > 28) setControlsOpen(false);
            }}
            onPointerCancel={() => {
              swipeStartXRef.current = null;
            }}
          >
            {/* Always-accessible Right-Middle Edge Handle + Quick Record/Stop */}
            <div className="flex flex-col items-center gap-2 rounded-l-2xl border border-r-0 border-white/20 bg-black/75 px-1.5 py-2.5 shadow-2xl backdrop-blur-md">
              <button
                type="button"
                onClick={() => setControlsOpen((o) => !o)}
                className="flex flex-col items-center gap-1 rounded-xl px-1.5 py-1.5 text-[10px] font-semibold text-amber-300 hover:bg-white/10"
                title={
                  controlsOpen
                    ? "Close controls (or swipe right)"
                    : "Open controls (or swipe left)"
                }
              >
                {controlsOpen ? (
                  <ChevronRight className="h-4 w-4" />
                ) : (
                  <ChevronLeft className="h-4 w-4" />
                )}
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </button>

              {recordingState === "idle" ? (
                <button
                  type="button"
                  disabled={!cameraReady}
                  onClick={() => {
                    setEditingPrompter(false);
                    if (showPrompter && prompterText.trim() && prompterSpeed > 0) {
                      setPrompterRunning(true);
                    }
                    startRecording();
                  }}
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg hover:bg-rose-500 disabled:opacity-40"
                  title={`Record ${mode === "byte" ? "Byte" : "Video"}`}
                >
                  <Video className="h-5 w-5" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={togglePauseRecording}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-600 text-white hover:bg-amber-500"
                    title={recordingState === "paused" ? "Resume" : "Pause"}
                  >
                    {recordingState === "paused" ? (
                      <Play className="h-4 w-4" />
                    ) : (
                      <Pause className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPrompterRunning(false);
                      stopRecording();
                    }}
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-950 shadow-lg hover:bg-slate-200"
                    title="Stop & Save"
                  >
                    <Square className="h-4 w-4 fill-current" />
                  </button>
                </>
              )}
            </div>

            {/* Expandable Controls Panel */}
            {controlsOpen && (
              <div className="mr-1 max-h-[75vh] w-64 space-y-2.5 overflow-y-auto rounded-2xl border border-white/20 bg-slate-950/90 p-3 text-xs text-white shadow-2xl backdrop-blur-md">
                <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                  <span className="font-semibold text-amber-300 inline-flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5" />
                    Studio Controls
                  </span>
                  <button
                    type="button"
                    onClick={() => setControlsOpen(false)}
                    className="rounded bg-white/10 px-2 py-0.5 text-[11px] text-slate-300 hover:bg-white/20"
                  >
                    Hide
                  </button>
                </div>

                {/* Recording Actions */}
                <div className="flex flex-wrap gap-1.5">
                  {recordingState === "idle" ? (
                    <button
                      type="button"
                      disabled={!cameraReady}
                      onClick={() => {
                        setEditingPrompter(false);
                        if (
                          showPrompter &&
                          prompterText.trim() &&
                          prompterSpeed > 0
                        ) {
                          setPrompterRunning(true);
                        }
                        startRecording();
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 font-semibold text-white hover:bg-rose-500 disabled:opacity-40"
                    >
                      <Video className="h-3.5 w-3.5" />
                      Record {mode === "byte" ? "Byte" : "Video"}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={togglePauseRecording}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-amber-600 px-2.5 py-2 font-semibold text-white hover:bg-amber-500"
                      >
                        {recordingState === "paused" ? (
                          <Play className="h-3.5 w-3.5" />
                        ) : (
                          <Pause className="h-3.5 w-3.5" />
                        )}
                        {recordingState === "paused" ? "Resume" : "Pause"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPrompterRunning(false);
                          stopRecording();
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-white px-2.5 py-2 font-bold text-slate-950 hover:bg-slate-200"
                      >
                        <Square className="h-3 w-3 fill-current" />
                        Stop
                      </button>
                    </>
                  )}
                </div>

                {/* Teleprompter Controls */}
                <div className="space-y-2 rounded-xl border border-white/10 bg-white/5 p-2.5">
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => setShowPrompter((v) => !v)}
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                        showPrompter
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-white/10 text-slate-300"
                      }`}
                    >
                      {showPrompter ? "Prompter On" : "Prompter Off"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowPrompter(true);
                        setEditingPrompter(false);
                        setPrompterRunning((r) => !r);
                      }}
                      className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2.5 py-1 text-[11px] font-medium hover:bg-white/25"
                    >
                      {prompterRunning ? (
                        <Pause className="h-3 w-3" />
                      ) : (
                        <Play className="h-3 w-3" />
                      )}
                      {prompterRunning ? "Pause" : "Scroll"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowPrompter(true);
                        setPrompterRunning(false);
                        setEditingPrompter((v) => !v);
                      }}
                      className="rounded-md bg-white/15 px-2 py-1 text-[11px] font-medium hover:bg-white/25"
                    >
                      {editingPrompter ? "Done" : "Edit"}
                    </button>
                  </div>

                  {/* Speed 0-20 */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300">Speed (0–20)</span>
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setPrompterSpeed((s) => clampPrompterSpeed(s - 1))
                          }
                          className="rounded bg-white/10 px-1.5 py-0.5 text-white hover:bg-white/20"
                          title="Decrease teleprompter speed"
                        >
                          -
                        </button>
                        <span className="w-7 text-center font-mono font-bold text-amber-300">
                          {prompterSpeed}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setPrompterSpeed((s) => clampPrompterSpeed(s + 1))
                          }
                          className="rounded bg-white/10 px-1.5 py-0.5 text-white hover:bg-white/20"
                          title="Increase teleprompter speed"
                        >
                          +
                        </button>
                      </div>
                    </div>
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
                      className="w-full accent-amber-400"
                    />
                  </div>

                  {/* Background Opacity 0-85% */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300">Bg Opacity</span>
                      <span className="font-mono font-semibold text-sky-300">
                        {prompterOpacity}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={PROMPTER_MIN_OPACITY}
                      max={PROMPTER_MAX_OPACITY}
                      step={5}
                      value={prompterOpacity}
                      onChange={(e) =>
                        setPrompterOpacity(
                          clampPrompterOpacity(Number(e.target.value))
                        )
                      }
                      aria-label="Teleprompter background opacity"
                      className="w-full accent-sky-400"
                    />
                  </div>

                  {/* Font Size */}
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300">Text Size</span>
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setPrompterFont((f) => Math.max(14, f - 2))
                        }
                        className="rounded bg-white/10 px-2 py-0.5 text-white hover:bg-white/20"
                      >
                        A-
                      </button>
                      <span className="w-8 text-center font-mono">
                        {prompterFont}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPrompterFont((f) => Math.min(36, f + 2))
                        }
                        className="rounded bg-white/10 px-2 py-0.5 text-white hover:bg-white/20"
                      >
                        A+
                      </button>
                    </div>
                  </div>
                </div>

                {/* Native Phone Camera Shortcuts */}
                {recordingState === "idle" && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg bg-white/10 px-2 py-1.5 text-[11px] font-medium text-white hover:bg-white/20">
                      <Camera className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Back Cam</span>
                      <input
                        type="file"
                        accept="video/*"
                        capture="environment"
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) acceptExternalFile(f);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    <label className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg bg-white/10 px-2 py-1.5 text-[11px] font-medium text-white hover:bg-white/20">
                      <SwitchCamera className="h-3.5 w-3.5 text-sky-400" />
                      <span>Selfie App</span>
                      <input
                        type="file"
                        accept="video/*"
                        capture="user"
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) acceptExternalFile(f);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          /* Playback / Post-Recording Actions (safe top-below-bar position) */
          <div className="absolute right-3 top-14 z-30 flex flex-col gap-2 rounded-2xl border border-white/15 bg-black/80 p-2.5 backdrop-blur-md">
            <button
              type="button"
              onClick={() => recordedFile && triggerDownload(recordedFile)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              <Download className="h-4 w-4" />
              Save to Device
            </button>
            <button
              type="button"
              onClick={() => recordedFile && shareToGallery(recordedFile)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-xs font-medium text-slate-100 hover:bg-slate-700"
            >
              <Share2 className="h-4 w-4 text-sky-400" />
              Share / Gallery
            </button>
            <button
              type="button"
              onClick={clearRecording}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Record Another
            </button>
            <button
              type="button"
              disabled={sendingToEditor}
              onClick={openInVideoEditor}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              <Film className="h-4 w-4" />
              {sendingToEditor
                ? `Uploading ${uploadPct}%...`
                : "Edit in Video Editor"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

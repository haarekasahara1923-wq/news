"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  Download,
  FileText,
  Film,
  Pause,
  Play,
  RefreshCw,
  Share2,
  Square,
  SwitchCamera,
  Video,
} from "lucide-react";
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
    "video/mp4;codecs=avc1,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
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
  const [prompterFont, setPrompterFont] = useState(18);
  const prompterRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!prompterRunning || editingPrompter) return;
    const id = setInterval(() => {
      if (prompterRef.current) {
        prompterRef.current.scrollTop += prompterSpeed;
      }
    }, 50);
    return () => clearInterval(id);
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
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing } },
          audio: true,
        });
        streamRef.current = stream;
        if (videoPreviewRef.current) {
          videoPreviewRef.current.srcObject = stream;
          await videoPreviewRef.current.play().catch(() => undefined);
        }
        setCameraReady(true);
      } catch {
        setCameraError(
          "Camera permission denied or no camera found. Allow camera access or use the Phone Camera buttons below."
        );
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
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode } },
          audio: true,
        });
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
      } catch {
        if (!cancelled) {
          setCameraReady(false);
          setCameraError(
            "Camera permission denied or no camera found. Allow camera access or use the Phone Camera buttons below."
          );
        }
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
    chunksRef.current = [];
    setElapsedSec(0);
    const mimeType = pickSupportedMimeType();
    const recorder = mimeType
      ? new MediaRecorder(stream, { mimeType })
      : new MediaRecorder(stream);

    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunksRef.current.push(ev.data);
    };
    recorder.onstop = () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      const actualMime = recorder.mimeType || mimeType || "video/webm";
      const ext = actualMime.includes("mp4") ? "mp4" : "webm";
      const blob = new Blob(chunksRef.current, { type: actualMime });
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

    recorderRef.current = recorder;
    recorder.start(250);
    setRecordingState("recording");
    timerRef.current = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
  };

  const togglePauseRecording = () => {
    const rec = recorderRef.current;
    if (!rec) return;
    if (recordingState === "recording") {
      rec.pause();
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setRecordingState("paused");
    } else if (recordingState === "paused") {
      rec.resume();
      timerRef.current = setInterval(() => {
        setElapsedSec((prev) => prev + 1);
      }, 1000);
      setRecordingState("recording");
    }
  };

  const stopRecording = () => {
    const rec = recorderRef.current;
    if (!rec || rec.state === "inactive") return;
    setRecordedDurationSec(Math.max(1, elapsedSec));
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

        {/* Bottom Overlay: Prompter + Compact Controls */}
        <div className="absolute bottom-0 left-0 right-0 z-20 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-3 pt-8 pb-4 space-y-2.5">
          {!recordedUrl && showPrompter && (
            <div className="mx-auto max-w-2xl rounded-xl border border-white/15 bg-black/60 p-2.5 backdrop-blur-md">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-amber-300 inline-flex items-center gap-1">
                  <FileText className="h-3 w-3" />
                  Prompter
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPrompter(false);
                      setPrompterRunning((r) => !r);
                    }}
                    className="inline-flex items-center gap-1 rounded bg-white/15 px-2 py-0.5 font-medium text-white hover:bg-white/25"
                  >
                    {prompterRunning ? (
                      <Pause className="h-3 w-3" />
                    ) : (
                      <Play className="h-3 w-3" />
                    )}
                    {prompterRunning ? "Pause" : "Scroll"}
                  </button>
                  <label className="inline-flex items-center gap-1 text-slate-300">
                    Spd
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={prompterSpeed}
                      onChange={(e) =>
                        setPrompterSpeed(
                          Math.max(1, Math.min(6, Number(e.target.value) || 2))
                        )
                      }
                      className="w-10 rounded bg-white/10 px-1 py-0.5 text-center text-white"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1 text-slate-300">
                    Aa
                    <input
                      type="number"
                      min={14}
                      max={30}
                      value={prompterFont}
                      onChange={(e) =>
                        setPrompterFont(
                          Math.max(14, Math.min(30, Number(e.target.value) || 18))
                        )
                      }
                      className="w-10 rounded bg-white/10 px-1 py-0.5 text-center text-white"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setPrompterRunning(false);
                      setEditingPrompter((v) => !v);
                    }}
                    className="rounded bg-white/15 px-2 py-0.5 font-medium text-white hover:bg-white/25"
                  >
                    {editingPrompter ? "Done" : "Edit"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPrompter(false)}
                    className="rounded bg-white/10 px-2 py-0.5 text-slate-300 hover:bg-white/20"
                  >
                    Hide
                  </button>
                </div>
              </div>

              {editingPrompter ? (
                <textarea
                  rows={3}
                  value={prompterText}
                  onChange={(e) => setPrompterText(e.target.value)}
                  placeholder="Yahan apni anchor script likhein ya paste karein..."
                  className="w-full rounded-lg border border-white/20 bg-black/60 p-2 text-xs text-white placeholder:text-slate-400 focus:outline-none"
                />
              ) : (
                <div
                  ref={prompterRef}
                  className="max-h-28 overflow-y-auto whitespace-pre-wrap leading-snug text-white/95"
                  style={{ fontSize: prompterFont }}
                >
                  {prompterText || "Script khali hai — Edit par tap karke likhein."}
                </div>
              )}
            </div>
          )}

          {/* Controls Bar */}
          <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-center gap-2">
            {!recordedUrl ? (
              <>
                {recordingState === "idle" ? (
                  <>
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white/15 px-3 py-2 text-[11px] font-medium text-white backdrop-blur hover:bg-white/25">
                      <Camera className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Back Cam App</span>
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
                    <button
                      type="button"
                      disabled={!cameraReady}
                      onClick={() => {
                        setEditingPrompter(false);
                        if (showPrompter && prompterText.trim()) {
                          setPrompterRunning(true);
                        }
                        startRecording();
                      }}
                      className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg hover:bg-rose-500 disabled:opacity-40"
                    >
                      <Video className="h-4 w-4" />
                      Record {mode === "byte" ? "Byte" : "Video"}
                    </button>
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white/15 px-3 py-2 text-[11px] font-medium text-white backdrop-blur hover:bg-white/25">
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
                    {!showPrompter && (
                      <button
                        type="button"
                        onClick={() => setShowPrompter(true)}
                        className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-2 text-[11px] font-medium text-amber-300 backdrop-blur hover:bg-white/25"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Prompter
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={togglePauseRecording}
                      className="inline-flex items-center gap-1.5 rounded-full bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500"
                    >
                      {recordingState === "paused" ? (
                        <Play className="h-4 w-4" />
                      ) : (
                        <Pause className="h-4 w-4" />
                      )}
                      {recordingState === "paused" ? "Resume" : "Pause"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPrompterRunning(false);
                        stopRecording();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2 text-xs font-bold text-slate-950 hover:bg-slate-200"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                      Stop &amp; Save
                    </button>
                    {!showPrompter && (
                      <button
                        type="button"
                        onClick={() => setShowPrompter(true)}
                        className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-2 text-[11px] font-medium text-amber-300 backdrop-blur"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Prompter
                      </button>
                    )}
                  </>
                )}
              </>
            ) : (
              <div className="flex w-full flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => recordedFile && triggerDownload(recordedFile)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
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
                </div>

                <button
                  type="button"
                  disabled={sendingToEditor}
                  onClick={openInVideoEditor}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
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
      </div>
    </div>
  );
}

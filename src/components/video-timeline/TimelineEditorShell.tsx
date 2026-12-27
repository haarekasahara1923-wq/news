"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { Player, type PlayerRef } from "@remotion/player";
import {
  ArrowLeft,
  ArrowLeftToLine,
  ArrowRightToLine,
  AudioLines,
  Gauge,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Crop,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FilePlus2,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Keyboard,
  Languages,
  Layers,
  Lock,
  Mic,
  Music,
  Pause,
  Play,
  Plus,
  Redo2,
  Save,
  Scissors,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  AiPromptStudioModal,
  type AiStudioResult,
} from "@/components/ai/AiPromptStudioModal";
import { ColorDropperButton } from "@/components/shared/ColorDropperButton";
import { ShortcutsModal } from "@/components/shared/ShortcutsModal";
import { downloadToDevice } from "@/lib/download-client";
import {
  DEFAULT_VIDEO_SHORTCUTS,
  type ShortcutActionId,
  type ShortcutBinding,
  loadShortcuts,
  matchesShortcut,
  saveShortcuts,
} from "@/lib/shortcuts";
import {
  clearLastEditorRoute,
  loadEditorDraft,
  markEditorSessionAlive,
  saveEditorDraft,
  saveLastEditorRoute,
} from "@/lib/editor-session";

interface VideoEditorDraft {
  project: GoonjVideoProject;
  videoProjectId?: string;
  currentSec?: number;
  selectedClipId?: string | null;
  savedAt?: number;
}

function getLocalMediaDuration(file: File): Promise<number | null> {
  if (typeof document === "undefined") return Promise.resolve(null);
  const isAudio = file.type.startsWith("audio/");
  const isVideo = file.type.startsWith("video/");
  if (!isAudio && !isVideo) return Promise.resolve(null);
  return new Promise((resolve) => {
    const el = document.createElement(isAudio ? "audio" : "video");
    const objUrl = URL.createObjectURL(file);
    const timer = setTimeout(() => {
      URL.revokeObjectURL(objUrl);
      resolve(null);
    }, 5000);
    el.preload = "metadata";
    el.onloadedmetadata = () => {
      clearTimeout(timer);
      const d = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : null;
      URL.revokeObjectURL(objUrl);
      resolve(d);
    };
    el.onerror = () => {
      clearTimeout(timer);
      URL.revokeObjectURL(objUrl);
      resolve(null);
    };
    el.src = objUrl;
  });
}
import { EditorComposition } from "@/remotion/video/EditorComposition";
import {
  type GoonjVideoProject,
  type ShapeType,
  type TimelineClip,
  type TextAnimation,
  type TextEffect,
  type VideoRatio,
  getVideoDimensions,
  goonjVideoProjectSchema,
} from "@/lib/video-timeline/types";
import {
  buildCloudinaryProxyUrl,
  cutRangeFromClip,
  deleteClip,
  duplicateClip,
  recomputeProjectDuration,
  snapTime,
  splitClipAtTime,
  trimClip,
} from "@/lib/video-timeline/ops";
import {
  VIDEO_TEMPLATE_PRESETS,
  buildStarterVideoProject,
  reframeVideoProject,
} from "@/lib/video-timeline/presets";
import {
  detectMediaKind,
  uploadFileToCloudinary,
  uploadVideoToR2,
} from "@/lib/upload-client";
import {
  removeBackgroundFromUrl,
  type BgRemoveMode,
} from "@/lib/video-timeline/bg-remove";
import {
  TEXT_ANIMATION_OPTIONS,
  TEXT_EFFECT_OPTIONS,
  durationAfterSpeedChange,
} from "@/lib/video-timeline/effects";
import { makeClip, parseSrt } from "@/lib/video-timeline/clip-tools";
import { ClipEffectsPanel } from "./ClipEffectsPanel";
import {
  ExportQualityModal,
  NewVideoModal,
  ProjectPanel,
  RecentVideosModal,
  type RecentVideoRow,
} from "./ProjectPanels";
import type { ExportQuality } from "@/lib/render/quality";

const KonvaPlayerOverlay = dynamic(() => import("./KonvaPlayerOverlay"), {
  ssr: false,
});

const MAX_HISTORY = 60;

type CtxAction = "edit" | "split" | "duplicate" | "delete" | "delete-ripple";
const CTX_ITEMS: Array<{ action: CtxAction; label: string }> = [
  { action: "edit", label: "Edit settings" },
  { action: "split", label: "Split at playhead (S)" },
  { action: "duplicate", label: "Duplicate (Ctrl+D)" },
  { action: "delete", label: "Delete (Del)" },
  { action: "delete-ripple", label: "Delete & close gap" },
];

interface VideoProjectRecord {
  id: string;
  ratio: VideoRatio;
  templateId: string | null;
  json: Record<string, unknown>;
}

export function TimelineEditorShell({
  legacyProjectId,
}: {
  legacyProjectId: string;
}) {
  const router = useRouter();
  const [videoProjectId, setVideoProjectId] = useState<string | null>(null);
  const [project, setProject] = useState<GoonjVideoProject | null>(null);
  const [localMediaOverrides, setLocalMediaOverrides] = useState<
    Record<string, string>
  >({});
  const playerInputProps = useMemo(
    () =>
      project
        ? { project, useProxyMedia: true, localMediaOverrides }
        : null,
    [project, localMediaOverrides]
  );
  const playerStageRef = useRef<HTMLDivElement | null>(null);

  // Prevent Android WebView from showing its giant grey default play-icon poster on <video>
  useEffect(() => {
    const root = playerStageRef.current;
    if (!root) return;
    const TRANSPARENT_POSTER =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
    const patchVideos = () => {
      root.querySelectorAll("video").forEach((v) => {
        if (!v.poster) v.poster = TRANSPARENT_POSTER;
        v.playsInline = true;
        if (!v.dataset.framePrimed) {
          v.dataset.framePrimed = "1";
          const nudgeFrame = () => {
            if (v.paused && v.currentTime === 0 && v.readyState >= 2) {
              try {
                v.currentTime = 0.05;
              } catch {
                // ignore seek errors on unready media
              }
            }
          };
          if (v.readyState >= 2) {
            nudgeFrame();
          } else {
            v.addEventListener("loadeddata", nudgeFrame, { once: true });
          }
        }
      });
    };
    patchVideos();
    const obs = new MutationObserver(patchVideos);
    obs.observe(root, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, [project?.clips.length]);
  const [history, setHistory] = useState<GoonjVideoProject[]>([]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingState, setSavingState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");

  const [currentSec, setCurrentSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [pxPerSec, setPxPerSec] = useState(36);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [overlayEditMode, setOverlayEditMode] = useState(true);
  const [cropMode, setCropMode] = useState(false);
  const [desktopInspectorOpen, setDesktopInspectorOpen] = useState(true);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [showTrackMenu, setShowTrackMenu] = useState(false);
  const [previewZoom, setPreviewZoom] = useState(1);
  const [previewPan, setPreviewPan] = useState({ x: 0, y: 0 });
  const previewZoomRef = useRef(1);
  const insertAtSecRef = useRef<number | null>(null);
  const insertInputRef = useRef<HTMLInputElement | null>(null);
  const trackAddInputRef = useRef<HTMLInputElement | null>(null);
  const trackAddTargetRef = useRef<string | null>(null);
  const [showSpeedSheet, setShowSpeedSheet] = useState(false);
  const [speedDraft, setSpeedDraft] = useState<number | null>(null);
  const [showBgRemoveSheet, setShowBgRemoveSheet] = useState(false);
  const [showSegmentDeleteBar, setShowSegmentDeleteBar] = useState(false);
  const [overlayExtendClipId, setOverlayExtendClipId] = useState<string | null>(null);
  const lastOverlayTapRef = useRef<{ clipId: string; time: number } | null>(null);
  const [typingClipId, setTypingClipId] = useState<string | null>(null);
  const [showTextStyleClipId, setShowTextStyleClipId] = useState<string | null>(null);
  const typingInputRef = useRef<HTMLTextAreaElement | null>(null);

  const [showAiStudio, setShowAiStudio] = useState(false);
  const [showSplitModal, setShowSplitModal] = useState(false);
  const [splitTimeInput, setSplitTimeInput] = useState<number>(0);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [shortcuts, setShortcuts] = useState<ShortcutBinding[]>(() =>
    loadShortcuts("myportal:videoShortcuts", DEFAULT_VIDEO_SHORTCUTS)
  );
  const [downloadMp4Url, setDownloadMp4Url] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [renderStatus, setRenderStatus] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [micRecording, setMicRecording] = useState(false);
  const [showOverlayModal, setShowOverlayModal] = useState(false);
  const [overlayTab, setOverlayTab] = useState<"image" | "video">("image");
  const [galleryItems, setGalleryItems] = useState<
    Array<{ id: string; title: string; kind: string; mediaUrl: string }>
  >([]);
  const [textFocusTick, setTextFocusTick] = useState(0);
  const [showRecent, setShowRecent] = useState(false);
  const [showExportQuality, setShowExportQuality] = useState(false);
  const [exportQuality, setExportQuality] = useState<ExportQuality>("720p");
  const [showNewVideo, setShowNewVideo] = useState(false);
  const [creatingVideo, setCreatingVideo] = useState(false);
  const [bgTolerance, setBgTolerance] = useState(0.18);
  const [bgBusy, setBgBusy] = useState(false);
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    clipId: string;
  } | null>(null);
  const [holdTrimRange, setHoldTrimRange] = useState<{
    clipId: string;
    startSec: number;
    endSec: number;
  } | null>(null);
  const [cutMarkStart, setCutMarkStart] = useState<number | null>(null);
  const [cutMarkEnd, setCutMarkEnd] = useState<number | null>(null);

  // Two-finger pinch zoom/pan on the preview only; page itself stays locked.
  useEffect(() => {
    const el = playerStageRef.current;
    if (!el) return;
    let active = false;
    let lastDist = 0;
    let lastX = 0;
    let lastY = 0;
    const lock = (on: boolean) => {
      document.body.style.overflow = on ? "hidden" : "";
      document.documentElement.style.overflow = on ? "hidden" : "";
    };
    const dist = (e: TouchEvent) =>
      Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      active = true;
      lastDist = dist(e);
      lastX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      lastY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      e.preventDefault();
      lock(true);
    };
    const onMove = (e: TouchEvent) => {
      if (!active || e.touches.length !== 2 || lastDist <= 0) return;
      e.preventDefault();
      const d = dist(e);
      const nz = Math.min(4, Math.max(1, (previewZoomRef.current * d) / lastDist));
      previewZoomRef.current = nz;
      setPreviewZoom(nz);
      const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      const my = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      const limX = ((nz - 1) * el.clientWidth) / 2;
      const limY = ((nz - 1) * el.clientHeight) / 2;
      setPreviewPan((p) => ({
        x: Math.max(-limX, Math.min(limX, p.x + mx - lastX)),
        y: Math.max(-limY, Math.min(limY, p.y + my - lastY)),
      }));
      lastDist = d;
      lastX = mx;
      lastY = my;
    };
    const onEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        active = false;
        lock(false);
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      const nz = Math.min(4, Math.max(1, Number((previewZoomRef.current * factor).toFixed(2))));
      previewZoomRef.current = nz;
      setPreviewZoom(nz);
      if (nz <= 1.02) {
        setPreviewPan({ x: 0, y: 0 });
      }
    };
    let mousePanning = false;
    let panStartX = 0;
    let panStartY = 0;
    const onMouseDown = (e: MouseEvent) => {
      if (previewZoomRef.current <= 1.02) return;
      if (e.button !== 1 && !(e.button === 0 && e.altKey)) return;
      e.preventDefault();
      mousePanning = true;
      panStartX = e.clientX;
      panStartY = e.clientY;
    };
    const onMouseMove = (e: MouseEvent) => {
      if (!mousePanning) return;
      const nz = previewZoomRef.current;
      const limX = ((nz - 1) * el.clientWidth) / 2;
      const limY = ((nz - 1) * el.clientHeight) / 2;
      const dx = e.clientX - panStartX;
      const dy = e.clientY - panStartY;
      panStartX = e.clientX;
      panStartY = e.clientY;
      setPreviewPan((p) => ({
        x: Math.max(-limX, Math.min(limX, p.x + dx)),
        y: Math.max(-limY, Math.min(limY, p.y + dy)),
      }));
    };
    const onMouseUp = () => {
      mousePanning = false;
    };

    el.addEventListener("touchstart", onStart, { passive: false });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", onEnd);
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      lock(false);
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [loading]);

  const playerRef = useRef<PlayerRef | null>(null);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTrimRef = useRef<{
    clipId: string;
    startSec: number;
    endSec: number;
  } | null>(null);
  const holdTrimTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const currentSecRef = useRef(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micChunksRef = useRef<Blob[]>([]);
  const pinchDistRef = useRef<number | null>(null);
  const timelineScrollRef = useRef<HTMLDivElement | null>(null);
  const projectRef = useRef<GoonjVideoProject | null>(null);
  const historyRef = useRef<GoonjVideoProject[]>([]);
  const dragMovedRef = useRef(false);
  const historyIdxRef = useRef<number>(0);
  const addQuickClipRef = useRef<
    ((kind: "text" | "badge" | "subtitle" | "blur") => void) | null
  >(null);
  const splitSelectedAtPlayheadRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    fetch("/api/admin/gallery")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.items)) {
          setGalleryItems(d.items);
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    projectRef.current = project;
  }, [project]);

  useEffect(() => {
    historyRef.current = history;
    historyIdxRef.current = historyIdx;
  }, [history, historyIdx]);

  const proxyWidth = useMemo(() => {
    const raw = Number(process.env.NEXT_PUBLIC_VIDEO_PROXY_WIDTH ?? "720");
    return Number.isFinite(raw) ? raw : 720;
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const res = await fetch(
          `/api/video-projects?legacyProjectId=${encodeURIComponent(legacyProjectId)}`,
          { cache: "no-store" }
        );
        if (!res.ok) throw new Error("Failed to load video projects");
        const data = (await res.json()) as {
          videoProjects: VideoProjectRecord[];
        };
        if (cancelled) return;

        const requestedVpId =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search).get("vp")
            : null;
        let record: VideoProjectRecord | undefined =
          (requestedVpId
            ? data.videoProjects.find((r) => r.id === requestedVpId)
            : undefined) ?? data.videoProjects[0];
        if (!record) {
          const isBlank =
            typeof window !== "undefined" &&
            new URLSearchParams(window.location.search).get("blank") === "1";
          const createRes = await fetch("/api/video-projects", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ legacyProjectId, blank: isBlank }),
          });
          if (!createRes.ok) throw new Error("Failed to create timeline project");
          const created = (await createRes.json()) as {
            videoProject: VideoProjectRecord;
          };
          record = created.videoProject;
        }
        if (cancelled || !record) return;

        const rawParsed = goonjVideoProjectSchema.parse(record.json);
        let parsed = {
          ...rawParsed,
          tracks: rawParsed.tracks.map((t) => ({ ...t, collapsed: false })),
        };

        const draft = loadEditorDraft<VideoEditorDraft>(
          `goonj-video-draft-${legacyProjectId}`
        );
        const serverUpdatedMs =
          typeof (record as { updatedAt?: string }).updatedAt === "string"
            ? Date.parse((record as { updatedAt?: string }).updatedAt!)
            : 0;
        if (
          draft?.project &&
          draft.videoProjectId === record.id &&
          (!serverUpdatedMs || (draft.savedAt ?? 0) > serverUpdatedMs)
        ) {
          const draftParsed = goonjVideoProjectSchema.safeParse(draft.project);
          if (draftParsed.success) {
            parsed = {
              ...draftParsed.data,
              tracks: draftParsed.data.tracks.map((t) => ({
                ...t,
                collapsed: false,
              })),
            };
          }
        }

        setVideoProjectId(record.id);
        setProject(parsed);
        setHistory([parsed]);
        setHistoryIdx(0);

        if (
          typeof draft?.currentSec === "number" &&
          Number.isFinite(draft.currentSec) &&
          draft.currentSec > 0
        ) {
          const resumeSec = draft.currentSec;
          currentSecRef.current = resumeSec;
          setCurrentSec(resumeSec);
          setTimeout(() => {
            playerRef.current?.seekTo(Math.round(resumeSec * 30));
          }, 250);
        }
        if (draft?.selectedClipId) {
          setSelectedClipId(draft.selectedClipId);
        }
        if (typeof window !== "undefined") {
          const params = new URLSearchParams(window.location.search);
          if (params.has("blank")) {
            params.delete("blank");
            const qs = params.toString();
            window.history.replaceState(
              null,
              "",
              `${window.location.pathname}${qs ? `?${qs}` : ""}`
            );
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to initialize timeline"
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [legacyProjectId]);

  // Poll Player frame for playhead sync & keep red playhead centered while playing
  useEffect(() => {
    const timer = setInterval(() => {
      const p = playerRef.current;
      if (!p) return;
      const frame = p.getCurrentFrame();
      const sec = Number((frame / 30).toFixed(2));
      currentSecRef.current = sec;
      setCurrentSec(sec);
      const playing = p.isPlaying();
      setIsPlaying(playing);
      if (playing) {
        const scroller = timelineScrollRef.current;
        if (scroller) {
          const trackViewportW = Math.max(120, scroller.clientWidth - 144);
          scroller.scrollLeft = Math.max(0, sec * pxPerSec - trackViewportW / 2);
        }
      }
    }, 50);
    return () => clearInterval(timer);
  }, [pxPerSec]);

  const saveToServer = useCallback(
    async (next: GoonjVideoProject, createVersion = false): Promise<boolean> => {
      if (!videoProjectId) return false;
      setSavingState("saving");
      try {
        const res = await fetch(`/api/video-projects/${videoProjectId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ json: next, createVersion }),
        });
        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          setSavingState("error");
          setStatusNote(errData.error || `Save failed (${res.status})`);
          return false;
        }
        setSavingState("saved");
        return true;
      } catch {
        setSavingState("error");
        setStatusNote("Network error while saving project");
        return false;
      }
    },
    [setStatusNote, videoProjectId]
  );

  const commitProject = useCallback(
    (updater: (prev: GoonjVideoProject) => GoonjVideoProject) => {
      const prev = projectRef.current;
      if (!prev) return;
      const next = updater(prev);
      projectRef.current = next;
      setProject(next);

      const sliced = historyRef.current.slice(0, historyIdxRef.current + 1);
      const pushed = [...sliced, next].slice(-MAX_HISTORY);
      historyRef.current = pushed;
      historyIdxRef.current = pushed.length - 1;
      setHistory(pushed);
      setHistoryIdx(pushed.length - 1);

      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = setTimeout(() => {
        saveToServer(next, false);
      }, 900);

      saveEditorDraft<VideoEditorDraft>(`goonj-video-draft-${legacyProjectId}`, {
        project: next,
        videoProjectId: videoProjectId ?? undefined,
        currentSec: currentSecRef.current,
        selectedClipId,
        savedAt: Date.now(),
      });
    },
    [legacyProjectId, saveToServer, selectedClipId, videoProjectId]
  );

  const videoProjectIdRef = useRef<string | null>(null);
  const selectedClipIdRef = useRef<string | null>(null);
  useEffect(() => {
    videoProjectIdRef.current = videoProjectId;
  }, [videoProjectId]);
  useEffect(() => {
    selectedClipIdRef.current = selectedClipId;
  }, [selectedClipId]);

  useEffect(() => {
    markEditorSessionAlive();
    saveLastEditorRoute(
      `/editor/${legacyProjectId}/timeline`,
      project?.meta?.title || "Video Timeline"
    );
  }, [legacyProjectId, project?.meta?.title]);

  useEffect(() => {
    const persistNow = () => {
      const curr = projectRef.current;
      if (!curr) return;
      const vpId = videoProjectIdRef.current;
      saveEditorDraft<VideoEditorDraft>(`goonj-video-draft-${legacyProjectId}`, {
        project: curr,
        videoProjectId: vpId ?? undefined,
        currentSec: currentSecRef.current,
        selectedClipId: selectedClipIdRef.current,
        savedAt: Date.now(),
      });
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      if (vpId) {
        void fetch(`/api/video-projects/${vpId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ json: curr, createVersion: false }),
          keepalive: true,
        }).catch(() => {});
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") persistNow();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", persistNow);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", persistNow);
    };
  }, [legacyProjectId]);

  const undo = useCallback(() => {
    if (historyIdxRef.current <= 0) return;
    const idx = historyIdxRef.current - 1;
    const snap = historyRef.current[idx];
    if (!snap) return;
    historyIdxRef.current = idx;
    projectRef.current = snap;
    setHistoryIdx(idx);
    setProject(snap);
    saveToServer(snap, false);
  }, [saveToServer]);

  const redo = useCallback(() => {
    if (historyIdxRef.current >= historyRef.current.length - 1) return;
    const idx = historyIdxRef.current + 1;
    const snap = historyRef.current[idx];
    if (!snap) return;
    historyIdxRef.current = idx;
    projectRef.current = snap;
    setHistoryIdx(idx);
    setProject(snap);
    saveToServer(snap, false);
  }, [saveToServer]);

  const seekToSec = useCallback((sec: number) => {
    const clamped = Math.max(0, sec);
    currentSecRef.current = clamped;
    setCurrentSec(clamped);
    playerRef.current?.seekTo(Math.round(clamped * 30));
  }, []);

  const startHoldTrim = useCallback(() => {
    if (holdTrimRef.current) return;
    const cur = projectRef.current;
    if (!cur) return;
    const nowSec = currentSecRef.current;

    const chosen =
      (selectedClipId &&
        cur.clips.find(
          (c) =>
            c.id === selectedClipId &&
            !c.locked &&
            nowSec >= c.startSec &&
            nowSec < c.startSec + c.durationSec - 0.15
        )) ||
      cur.clips.find(
        (c) =>
          !c.locked &&
          (c.kind === "video" || c.trackId === "track-video") &&
          nowSec >= c.startSec &&
          nowSec < c.startSec + c.durationSec - 0.15
      );

    if (!chosen) {
      setStatusNote("Hold X to Cut: playhead kisi active clip ke andar rakhein.");
      return;
    }

    const clipEnd = chosen.startSec + chosen.durationSec;
    const initial = { clipId: chosen.id, startSec: nowSec, endSec: nowSec };
    holdTrimRef.current = initial;
    setHoldTrimRange(initial);
    setSelectedClipId(chosen.id);
    setStatusNote(`Trimming from ${nowSec.toFixed(1)}s — release key to cut!`);

    holdTrimTimerRef.current = setInterval(() => {
      const prevRange = holdTrimRef.current;
      if (!prevRange) return;
      const nextEnd = Math.min(
        clipEnd - 0.2,
        Number((prevRange.endSec + 0.08).toFixed(2))
      );
      if (nextEnd <= prevRange.endSec) return;
      const updated = { ...prevRange, endSec: nextEnd };
      holdTrimRef.current = updated;
      setHoldTrimRange(updated);
      seekToSec(nextEnd);
      const scroller = timelineScrollRef.current;
      if (scroller) {
        const trackViewportW = Math.max(120, scroller.clientWidth - 144);
        scroller.scrollLeft = Math.max(0, nextEnd * pxPerSec - trackViewportW / 2);
      }
    }, 50);
  }, [pxPerSec, seekToSec, selectedClipId, setStatusNote]);

  const finishHoldTrim = useCallback(() => {
    if (holdTrimTimerRef.current) {
      clearInterval(holdTrimTimerRef.current);
      holdTrimTimerRef.current = null;
    }
    const range = holdTrimRef.current;
    holdTrimRef.current = null;
    setHoldTrimRange(null);
    if (!range) return;

    const cutDur = Number((range.endSec - range.startSec).toFixed(2));
    if (cutDur < 0.15) {
      setStatusNote("Hold X thodi der dabaye rakhein cut karne ke liye.");
      return;
    }

    commitProject((prev) =>
      cutRangeFromClip(prev, range.clipId, range.startSec, range.endSec)
    );
    seekToSec(range.startSec);
    setStatusNote(
      `Cut ${range.startSec.toFixed(1)}s → ${range.endSec.toFixed(1)}s (${cutDur.toFixed(1)}s removed)`
    );
  }, [commitProject, seekToSec, setStatusNote]);

  const markCutStart = useCallback(() => {
    const sec = Number(currentSecRef.current.toFixed(2));
    setCutMarkStart(sec);
    if (cutMarkEnd !== null && cutMarkEnd <= sec) {
      setCutMarkEnd(null);
    }
    setStatusNote(`Start Cut marked at ${sec.toFixed(1)}s — ab End Cut par le jakar "End Cut" dabayein`);
  }, [cutMarkEnd]);

  const markCutEnd = useCallback(() => {
    const sec = Number(currentSecRef.current.toFixed(2));
    const start = cutMarkStart ?? 0;
    if (Math.abs(sec - start) < 0.15) {
      setStatusNote("Start aur End ke beech kam se kam 0.2s ka gap rakhein.");
      return;
    }
    if (sec < start) {
      setCutMarkStart(sec);
      setCutMarkEnd(start);
      setStatusNote(
        `Cut Box ready: ${sec.toFixed(1)}s – ${start.toFixed(1)}s — ab "Delete Cut" dabayein`
      );
    } else {
      if (cutMarkStart === null) setCutMarkStart(0);
      setCutMarkEnd(sec);
      setStatusNote(
        `Cut Box ready: ${start.toFixed(1)}s – ${sec.toFixed(1)}s — ab "Delete Cut" dabayein`
      );
    }
  }, [cutMarkStart]);

  const deleteMarkedCut = useCallback(() => {
    if (cutMarkStart === null || cutMarkEnd === null) return;
    const boxStart = Math.min(cutMarkStart, cutMarkEnd);
    const boxEnd = Math.max(cutMarkStart, cutMarkEnd);
    const cutDur = Number((boxEnd - boxStart).toFixed(2));
    if (cutDur < 0.15) {
      setStatusNote("Cut range kam se kam 0.2s honi chahiye.");
      return;
    }
    const cur = projectRef.current;
    if (!cur) return;

    const overlaps = (c: TimelineClip) =>
      !c.locked && c.startSec < boxEnd && c.startSec + c.durationSec > boxStart;

    const target =
      (selectedClipId &&
        cur.clips.find((c) => c.id === selectedClipId && overlaps(c))) ||
      cur.clips.find(
        (c) =>
          overlaps(c) &&
          (c.kind === "video" || c.kind === "image") &&
          !c.trackId.startsWith("track-overlay")
      ) ||
      cur.clips.find(overlaps);

    if (!target) {
      setStatusNote("Selected Cut Box me koi unlocked clip nahi mila.");
      return;
    }

    commitProject((prev) =>
      cutRangeFromClip(prev, target.id, boxStart, boxEnd)
    );
    setCutMarkStart(null);
    setCutMarkEnd(null);
    seekToSec(boxStart);
    setStatusNote(
      `Deleted ${boxStart.toFixed(1)}s → ${boxEnd.toFixed(1)}s (${cutDur.toFixed(1)}s removed)`
    );
  }, [commitProject, cutMarkEnd, cutMarkStart, seekToSec, selectedClipId]);

  const togglePlay = useCallback(() => {
    const p = playerRef.current;
    if (!p) return;
    if (p.isPlaying()) p.pause();
    else p.play();
  }, []);

  const updateClip = useCallback(
    (clipId: string, patch: Partial<TimelineClip>) => {
      commitProject((prev) =>
        recomputeProjectDuration({
          ...prev,
          clips: prev.clips.map((c) => (c.id === clipId ? { ...c, ...patch } : c)),
        })
      );
    },
    [commitProject, setStatusNote]
  );

  useEffect(() => {
    if (videoProjectId) {
      try {
        window.localStorage.setItem("goonj:lastVideoProjectId", videoProjectId);
      } catch {
        /* storage unavailable */
      }
    }
  }, [videoProjectId]);

  const selectClip = useCallback(
    (id: string | null, focusText = false, openSheet = true) => {
      setSelectedClipId(id);
      if (id && openSheet) {
        setDesktopInspectorOpen(true);
        if (typeof window !== "undefined" && window.innerWidth < 1024) {
          setMobileSheetOpen(true);
        }
      }
      if (id && focusText) setTextFocusTick((t) => t + 1);
    },
    []
  );

  const flushSave = useCallback(async () => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
      if (projectRef.current) await saveToServer(projectRef.current, false);
    }
  }, [saveToServer]);

  const switchToRecord = useCallback(
    async (record: {
      id: string;
      legacyProjectId?: string | null;
      json: Record<string, unknown>;
    }) => {
      try {
        void flushSave();
        const raw = goonjVideoProjectSchema.parse(record.json);
        const parsed = {
          ...raw,
          tracks: raw.tracks.map((t) => ({ ...t, collapsed: false })),
        };
        projectRef.current = parsed;
        historyRef.current = [parsed];
        historyIdxRef.current = 0;
        setVideoProjectId(record.id);
        setProject(parsed);
        setHistory([parsed]);
        setHistoryIdx(0);
        setSelectedClipId(null);
        setSavingState("idle");
        seekToSec(0);
        const targetLegacy = record.legacyProjectId || legacyProjectId;
        const nextUrl = `/editor/${targetLegacy}/timeline?vp=${record.id}`;
        saveLastEditorRoute(nextUrl, parsed.meta.title || "Video Timeline");
        if (typeof window !== "undefined") {
          window.history.replaceState(null, "", nextUrl);
        }
        setStatusNote(`Opened "${parsed.meta.title}"`);
      } catch (err) {
        setStatusNote(
          err instanceof Error ? `Could not open video: ${err.message}` : "Could not open video"
        );
      }
    },
    [flushSave, legacyProjectId, seekToSec, setStatusNote]
  );

  const createNewVideo = useCallback(
    async (opts: {
      title: string;
      ratio: VideoRatio;
      templateId: string;
      blank: boolean;
    }) => {
      setCreatingVideo(true);
      try {
        await flushSave();
        const cur = projectRef.current;
        const base = buildStarterVideoProject({
          templateId: opts.templateId,
          ratio: opts.ratio,
          title: opts.title,
          channelName: cur?.meta.channelName,
          logoUrl: cur?.meta.logoUrl,
        });
        const isBlank = opts.blank || opts.templateId === "BLANK";
        const json: GoonjVideoProject = isBlank
          ? {
              ...base,
              meta: {
                ...base.meta,
                templateId: "BLANK",
                title: opts.title,
                durationSec: 1,
                tickerText: "",
                location: "",
                reporter: "",
                channelName: "",
              },
              clips: [],
            }
          : { ...base, meta: { ...base.meta, title: opts.title } };
        const res = await fetch("/api/video-projects", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            templateId: opts.templateId,
            ratio: opts.ratio,
            json,
          }),
        });
        if (!res.ok) throw new Error("Could not create the new video");
        const data = (await res.json()) as { videoProject: VideoProjectRecord };
        await switchToRecord(data.videoProject);
        setShowNewVideo(false);
        setStatusNote(
          opts.blank
            ? "New blank video ready — import a video or photo to begin"
            : "New template video created"
        );
      } catch (err) {
        setStatusNote(err instanceof Error ? err.message : "Create failed");
      } finally {
        setCreatingVideo(false);
      }
    },
    [flushSave, setShowNewVideo, setStatusNote, switchToRecord]
  );

  const handleRemoveBackground = useCallback(
    async (clip: TimelineClip | null, mode: BgRemoveMode = "auto") => {
      if (!clip || clip.kind !== "image") return;
      setBgBusy(true);
      setStatusNote(
        mode === "auto"
          ? "Removing plain background..."
          : `Removing ${mode} screen...`
      );
      try {
        const src = clip.originalSourceUrl ?? clip.sourceUrl;
        const blob = await removeBackgroundFromUrl(src, bgTolerance, 1800, mode);
        const file = new File([blob], `cutout-${Date.now()}.png`, {
          type: "image/png",
        });
        const res = await uploadFileToCloudinary({ file });
        updateClip(clip.id, {
          originalSourceUrl: src,
          sourceUrl: res.secureUrl,
          proxyUrl: res.secureUrl,
          cloudinaryPublicId: res.publicId,
        });
        setStatusNote("Background removed — use Restore original to undo");
      } catch (err) {
        setStatusNote(
          err instanceof Error ? err.message : "Background removal failed"
        );
      } finally {
        setBgBusy(false);
      }
    },
    [bgTolerance, setStatusNote, updateClip]
  );

  const patchMeta = useCallback(
    (patch: Partial<GoonjVideoProject["meta"]>) => {
      commitProject((prev) => ({ ...prev, meta: { ...prev.meta, ...patch } }));
    },
    [commitProject]
  );

  const handleBackgroundFile = useCallback(
    async (file: File) => {
      setUploading(true);
      setStatusNote("Uploading background image...");
      try {
        const res = await uploadFileToCloudinary({ file });
        if (res.kind !== "image") throw new Error("Please choose an image file");
        patchMeta({ backgroundImage: res.secureUrl });
        setStatusNote("Background image set");
      } catch (err) {
        setStatusNote(err instanceof Error ? err.message : "Upload failed");
      } finally {
        setUploading(false);
      }
    },
    [patchMeta, setStatusNote]
  );

  const addShapeClip = useCallback(
    (shapeType: ShapeType = "rect") => {
      const cur = projectRef.current;
      if (!cur) return;
      const dims = getVideoDimensions(cur.meta.ratio);
      const size = Math.round(Math.min(dims.width, dims.height) * 0.28);
      const id = `shape-${Date.now().toString(36)}`;
      const clip = makeClip({
        id,
        trackId: "track-overlay",
        kind: "shape",
        name: `Shape (${shapeType})`,
        startSec: Number((Math.floor(currentSec * 30) / 30).toFixed(3)),
        durationSec: 4,
        shapeType,
        fill: "#EF4444",
        borderColor: "#FFFFFF",
        borderWidth: 0,
        cornerRadius: 12,
        transform: {
          x: Math.round((dims.width - size) / 2),
          y: Math.round((dims.height - size) / 2),
          width: size,
          height: size,
          scale: 1,
          rotation: 0,
          opacity: 1,
        },
      });
      commitProject((prev) =>
        recomputeProjectDuration({
          ...prev,
          tracks: prev.tracks.map((t) =>
            t.id === "track-overlay" ? { ...t, collapsed: false } : t
          ),
          clips: [...prev.clips, clip],
        })
      );
      selectClip(id, true, true);
      setStatusNote(`Added ${shapeType} shape at ${clip.startSec.toFixed(1)}s`);
    },
    [commitProject, currentSec, selectClip, setStatusNote]
  );

  const handleImportSrt = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const cues = parseSrt(text);
        if (cues.length === 0) {
          setStatusNote("No valid subtitles found in SRT/VTT file");
          return;
        }
        const newClips = cues.map((cue, idx) =>
          makeClip({
            id: `sub-${Date.now().toString(36)}-${idx}`,
            trackId: "track-subtitles",
            kind: "subtitle",
            name: `Sub ${idx + 1}`,
            startSec: Number(cue.startSec.toFixed(2)),
            durationSec: Math.max(0.4, Number((cue.endSec - cue.startSec).toFixed(2))),
            text: cue.text,
            fontSize: 34,
            fill: "#FFFFFF",
            bgColor: "#090D16",
            align: "center",
          })
        );
        commitProject((prev) =>
          recomputeProjectDuration({
            ...prev,
            tracks: prev.tracks.map((t) =>
              t.id === "track-subtitles" ? { ...t, collapsed: false } : t
            ),
            clips: [...prev.clips, ...newClips],
          })
        );
        setStatusNote(`Imported ${newClips.length} subtitles from ${file.name}`);
      } catch {
        setStatusNote("Could not read subtitle file");
      }
    },
    [commitProject, setStatusNote]
  );

  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("click", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [ctxMenu]);

  const runCtxAction = (action: CtxAction) => {
    if (!ctxMenu) return;
    const id = ctxMenu.clipId;
    if (action === "edit") selectClip(id, true);
    else if (action === "split")
      commitProject((prev) => splitClipAtTime(prev, id, currentSec));
    else if (action === "duplicate")
      commitProject((prev) => duplicateClip(prev, id));
    else {
      commitProject((prev) => deleteClip(prev, id, action === "delete-ripple"));
      setSelectedClipId(null);
    }
    setCtxMenu(null);
  };

  const timelineReady = !!project;
  useEffect(() => {
    const el = timelineScrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setPxPerSec((z) =>
          Math.min(100, Math.max(16, Math.round(z - e.deltaY * 0.05)))
        );
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [timelineReady]);

  useEffect(() => {
    const shortcutMap = new Map<ShortcutActionId, string>(
      shortcuts.map((s) => [s.id, s.combo])
    );
    const match = (e: KeyboardEvent, id: ShortcutActionId) => {
      const combo = shortcutMap.get(id);
      return combo ? matchesShortcut(e, combo) : false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      const key = e.key.toLowerCase();

      if (
        selectedClipId &&
        (match(e, "bold") ||
          match(e, "italic") ||
          match(e, "underline") ||
          ((e.ctrlKey || e.metaKey) &&
            (key === "]" ||
              key === "[" ||
              (e.shiftKey && (key === "l" || key === "e" || key === "r")))))
      ) {
        const sel = projectRef.current?.clips.find((c) => c.id === selectedClipId);
        if (sel && (sel.kind === "text" || sel.kind === "badge" || sel.kind === "subtitle")) {
          e.preventDefault();
          e.stopPropagation();
          if (match(e, "bold")) {
            updateClip(sel.id, {
              fontWeight: Number(sel.fontWeight ?? "700") >= 700 ? "400" : "800",
            });
          } else if (match(e, "italic")) {
            updateClip(sel.id, {
              fontStyle: sel.fontStyle === "italic" ? "normal" : "italic",
            });
          } else if (match(e, "underline")) {
            updateClip(sel.id, {
              textDecoration: sel.textDecoration === "underline" ? "" : "underline",
            });
          } else if (key === "]") {
            updateClip(sel.id, {
              fontSize: Math.min(160, (sel.fontSize || 32) + 2),
            });
          } else if (key === "[") {
            updateClip(sel.id, {
              fontSize: Math.max(14, (sel.fontSize || 32) - 2),
            });
          } else if (e.shiftKey && key === "l") {
            updateClip(sel.id, { align: "left" });
          } else if (e.shiftKey && key === "e") {
            updateClip(sel.id, { align: "center" });
          } else if (e.shiftKey && key === "r") {
            updateClip(sel.id, { align: "right" });
          }
          return;
        }
      }

      if (isInput) return;

      const total = projectRef.current?.meta.durationSec ?? 0;
      if (key === "arrowleft" || key === "arrowright") {
        e.preventDefault();
        const dir = key === "arrowleft" ? -1 : 1;
        seekToSec(
          Math.min(total, Math.max(0, currentSec + dir * (e.shiftKey ? 1 : 1 / 30)))
        );
        return;
      }
      if (key === "home") {
        e.preventDefault();
        seekToSec(0);
        return;
      }
      if (key === "end") {
        e.preventDefault();
        seekToSec(total);
        return;
      }
      if (key === "escape") {
        setSelectedClipId(null);
        return;
      }
      if (match(e, "duplicate") && selectedClipId) {
        e.preventDefault();
        commitProject((prev) => duplicateClip(prev, selectedClipId));
        return;
      }
      if (match(e, "save")) {
        e.preventDefault();
        if (projectRef.current) saveToServer(projectRef.current, true);
        return;
      }

      if (match(e, "playPause") || key === "k") {
        e.preventDefault();
        togglePlay();
      } else if (key === "j") {
        e.preventDefault();
        seekToSec(currentSec - 1);
      } else if (key === "l") {
        e.preventDefault();
        seekToSec(currentSec + 1);
      } else if (e.key === "AudioVolumeDown" || e.code === "AudioVolumeDown") {
        e.preventDefault();
        splitSelectedAtPlayheadRef.current?.();
      } else if (match(e, "split") && selectedClipId) {
        e.preventDefault();
        commitProject((prev) => splitClipAtTime(prev, selectedClipId, currentSec));
      } else if (match(e, "holdTrim")) {
        e.preventDefault();
        if (!e.repeat) {
          startHoldTrim();
        }
      } else if (match(e, "undo")) {
        e.preventDefault();
        undo();
      } else if (match(e, "redo")) {
        e.preventDefault();
        redo();
      } else if (match(e, "addText")) {
        e.preventDefault();
        addQuickClipRef.current?.("text");
      } else if (match(e, "addSubtitle")) {
        e.preventDefault();
        addQuickClipRef.current?.("subtitle");
      } else if (match(e, "addBadge")) {
        e.preventDefault();
        addQuickClipRef.current?.("badge");
      } else if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedClipId
      ) {
        e.preventDefault();
        commitProject((prev) => deleteClip(prev, selectedClipId, false));
        setSelectedClipId(null);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (match(e, "holdTrim") && holdTrimRef.current) {
        e.preventDefault();
        finishHoldTrim();
      }
    };
    const onWindowBlur = () => {
      if (holdTrimRef.current) finishHoldTrim();
    };
    const onVolumeCut = () => {
      splitSelectedAtPlayheadRef.current?.();
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", onWindowBlur);
    window.addEventListener("goonj:volume-cut", onVolumeCut);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", onWindowBlur);
      window.removeEventListener("goonj:volume-cut", onVolumeCut);
    };
  }, [
    shortcuts,
    togglePlay,
    seekToSec,
    currentSec,
    selectedClipId,
    commitProject,
    updateClip,
    undo,
    redo,
    saveToServer,
    startHoldTrim,
    finishHoldTrim,
  ]);

  const handleUploadMedia = async (
    file: File,
    insertAtSec?: number,
    forceTrackId?: string
  ) => {
    const cur = projectRef.current;
    if (!cur) return;
    setUploading(true);
    setUploadProgress(0);
    setStatusNote(`Uploading ${file.name}...`);
    try {
      const isVideoFile = detectMediaKind(file) === "video";
      const uploader = isVideoFile ? uploadVideoToR2 : uploadFileToCloudinary;
      const [localDur, res] = await Promise.all([
        getLocalMediaDuration(file),
        uploader({
          file,
          onProgress: (pct) => {
            setUploadProgress(pct);
            setStatusNote(
              `Uploading ${file.name}${isVideoFile ? " to R2" : ""}... ${pct}%`
            );
          },
        }),
      ]);
      const resolvedDuration = localDur ?? res.durationSec ?? 5;
      if (isVideoFile && res.secureUrl) {
        const localBlobUrl = URL.createObjectURL(file);
        setLocalMediaOverrides((prev) => ({
          ...prev,
          [res.secureUrl]: localBlobUrl,
        }));
      }
      const dims = getVideoDimensions(cur.meta.ratio);
      const isAudio = res.kind === "audio";
      if (forceTrackId && !isAudio) {
        throw new Error("Is track par sirf audio file import hoti hai");
      }
      const trackId =
        forceTrackId && isAudio
          ? forceTrackId
          : isAudio
            ? "track-music"
            : "track-video";
      const id = `clip-${Date.now().toString(36)}`;

      const trackClips = cur.clips.filter((c) => c.trackId === trackId);
      const insertAt =
        !isAudio && typeof insertAtSec === "number" ? insertAtSec : null;
      const nextStart =
        insertAt ??
        trackClips.reduce(
          (acc, c) => Math.max(acc, c.startSec + c.durationSec),
          0
        );

      const newClip: TimelineClip = {
        id,
        trackId,
        kind: isAudio ? "audio" : res.kind === "video" ? "video" : "image",
        name: file.name.slice(0, 24),
        startSec: Number(nextStart.toFixed(2)),
        durationSec: Math.max(1, Number(resolvedDuration.toFixed(2))),
        sourceUrl: res.secureUrl,
        proxyUrl: isAudio
          ? res.secureUrl
          : buildCloudinaryProxyUrl(res.secureUrl, proxyWidth),
        cloudinaryPublicId: res.publicId,
        trimInSec: 0,
        trimOutSec: 0,
        speed: 1,
        volume: isAudio ? 0.75 : 0.9,
        fadeInSec: 0,
        fadeOutSec: 0,
        autoDucking: isAudio,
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
        textAnimation: "fade",
        mediaLabel: "none",
        blurRadius: 18,
        locked: false,
        hidden: false,
      };

      commitProject((prev) =>
        recomputeProjectDuration({
          ...prev,
          tracks: prev.tracks.map((t) =>
            t.id === trackId ? { ...t, collapsed: false, muted: false } : t
          ),
          clips:
            insertAt !== null
              ? [
                  ...prev.clips.map((c) =>
                    c.trackId === trackId && c.startSec >= insertAt - 0.01
                      ? {
                          ...c,
                          startSec: Number(
                            (c.startSec + newClip.durationSec).toFixed(2)
                          ),
                        }
                      : c
                  ),
                  newClip,
                ]
              : [...prev.clips, newClip],
        })
      );
      setSelectedClipId(id);
      seekToSec(newClip.startSec + 0.05);
      setTimeout(() => {
        seekToSec(newClip.startSec + 0.05);
        timelineScrollRef.current?.scrollTo({
          left: Math.max(0, newClip.startSec * pxPerSec - 80),
          top: isAudio ? 220 : 0,
          behavior: "smooth",
        });
      }, 220);
      setStatusNote(
        `Added "${newClip.name}" at ${newClip.startSec.toFixed(1)}s`
      );
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const addQuickClip = (kind: "text" | "badge" | "subtitle" | "blur") => {
    if (!project) return;
    const dims = getVideoDimensions(project.meta.ratio);
    const id = `${kind}-${Date.now().toString(36)}`;
    const trackMap = {
      text: "track-text",
      badge: "track-text",
      subtitle: "track-subtitles",
      blur: "track-blur",
    } as const;

    const newClip: TimelineClip = {
      id,
      trackId: trackMap[kind],
      kind,
      name:
        kind === "blur"
          ? "Blur Box"
          : kind === "subtitle"
          ? "Subtitle"
          : kind === "badge"
          ? "Breaking Badge"
          : "Text Overlay",
      startSec: Number((Math.floor(currentSec * 30) / 30).toFixed(3)),
      durationSec: 4,
      sourceUrl: "",
      proxyUrl: "",
      cloudinaryPublicId: "",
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
        x: 64,
        y:
          kind === "badge"
            ? 72
            : kind === "subtitle"
              ? Math.round(dims.height * 0.72)
              : Math.round(dims.height * 0.45),
        width: kind === "blur" ? 260 : dims.width - 128,
        height: kind === "blur" ? 200 : kind === "badge" ? 54 : 120,
        scale: 1,
        rotation: 0,
        opacity: 1,
      },
      keyframes: [],
      transitionIn: "none",
      transitionOut: "none",
      text: kind === "badge" ? "ब्रेकिंग न्यूज़" : "",
      fontFamily: "Noto Sans Devanagari",
      fontSize: kind === "badge" ? 24 : 38,
      fill: "#FFFFFF",
      bgColor:
        kind === "badge"
          ? "#DC2626"
          : kind === "subtitle"
          ? "rgba(9,13,22,0.85)"
          : "",
      align: kind === "text" ? "left" : "center",
      textAnimation: "none",
      mediaLabel: "none",
      blurRadius: 20,
      locked: false,
      hidden: false,
    };

    commitProject((prev) =>
      recomputeProjectDuration({
        ...prev,
        meta:
          kind === "subtitle"
            ? { ...prev.meta, burnInSubtitles: true }
            : prev.meta,
        tracks: prev.tracks.map((t) =>
          t.id === newClip.trackId ? { ...t, collapsed: false, hidden: false } : t
        ),
        clips: [...prev.clips, newClip],
      })
    );
    setSelectedClipId(id);
    setDesktopInspectorOpen(true);
    if (kind === "text" || kind === "subtitle" || kind === "badge") {
      flushSync(() => {
        setOverlayExtendClipId(null);
        setShowTextStyleClipId(null);
        setTypingClipId(id);
        setTextFocusTick((t) => t + 1);
      });
      typingInputRef.current?.focus();
    }
    setTimeout(() => {
      timelineScrollRef.current?.scrollTo({
        left: Math.max(0, newClip.startSec * pxPerSec - 80),
        top: kind === "subtitle" || kind === "blur" ? 120 : 40,
        behavior: "smooth",
      });
    }, 60);
    setStatusNote(`Added ${newClip.name} — type below`);
  };

  useEffect(() => {
    addQuickClipRef.current = addQuickClip;
  });

  const addOverlayClip = (
    kind: "image" | "video",
    sourceUrl: string,
    name: string,
    durationSec = 5
  ) => {
    const cur = projectRef.current;
    if (!cur) return;
    const dims = getVideoDimensions(cur.meta.ratio);
    const id = `overlay-${Date.now().toString(36)}`;
    const boxW = Math.round(dims.width * 0.45);
    const boxH = Math.round(dims.height * 0.35);
    const startSec = Number((Math.floor(currentSec * 30) / 30).toFixed(3));
    const safeDur = Math.max(1, Number(durationSec.toFixed(2)));
    const endSec = startSec + safeDur;

    const overlaySlots = ["track-overlay", "track-overlay-2", "track-overlay-3"] as const;
    const slotLabels: Record<string, string> = {
      "track-overlay": "Overlay 1 (PiP)",
      "track-overlay-2": "Overlay 2 (PiP)",
      "track-overlay-3": "Overlay 3 (PiP)",
    };
    const chosenTrackId =
      overlaySlots.find((tid) => {
        const overlapping = cur.clips.some(
          (c) =>
            c.trackId === tid &&
            c.startSec < endSec &&
            c.startSec + c.durationSec > startSec
        );
        return !overlapping;
      }) ??
      overlaySlots[
        cur.clips.filter((c) => c.trackId.startsWith("track-overlay")).length %
          overlaySlots.length
      ];
    const slotIdx = overlaySlots.indexOf(chosenTrackId);
    const offsetPx = slotIdx * 44;

    const newClip: TimelineClip = {
      id,
      trackId: chosenTrackId,
      kind,
      name: name.slice(0, 24),
      startSec,
      durationSec: safeDur,
      sourceUrl,
      proxyUrl: buildCloudinaryProxyUrl(sourceUrl, proxyWidth),
      cloudinaryPublicId: "",
      trimInSec: 0,
      trimOutSec: 0,
      speed: 1,
      volume: 1,
      fadeInSec: 0,
      fadeOutSec: 0,
      autoDucking: false,
      fitMode: "fit",
      focalPoint: { x: 0.5, y: 0.5 },
      transform: {
        x: Math.max(20, Math.round((dims.width - boxW) / 2) + offsetPx),
        y: Math.max(20, Math.round((dims.height - boxH) / 2) + offsetPx),
        width: boxW,
        height: boxH,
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
      textAnimation: "fade",
      mediaLabel: "none",
      blurRadius: 18,
      locked: false,
      hidden: false,
    };

    commitProject((prev) => {
      let nextTracks = prev.tracks.map((t) =>
        t.id === chosenTrackId ? { ...t, collapsed: false, hidden: false } : t
      );
      if (!nextTracks.some((t) => t.id === chosenTrackId)) {
        const insertAfter = nextTracks.reduce(
          (lastIdx, t, idx) =>
            t.id.startsWith("track-overlay") ? idx : lastIdx,
          0
        );
        const newTrack = {
          id: chosenTrackId,
          name: slotLabels[chosenTrackId] ?? "Overlay (PiP)",
          type: "overlay" as const,
          locked: false,
          hidden: false,
          muted: false,
          collapsed: false,
        };
        nextTracks = [
          ...nextTracks.slice(0, insertAfter + 1),
          newTrack,
          ...nextTracks.slice(insertAfter + 1),
        ];
      }
      return recomputeProjectDuration({
        ...prev,
        tracks: nextTracks,
        clips: [...prev.clips, newClip],
      });
    });
    setSelectedClipId(id);
    setDesktopInspectorOpen(true);
    setOverlayEditMode(true);
    setShowOverlayModal(false);
    seekToSec(startSec + 0.05);
    setStatusNote(`Added ${slotLabels[chosenTrackId] ?? "Overlay"} "${newClip.name}" — drag/resize on preview`);
  };

  const extendOverlayClip = (
    direction: "left" | "right" | "both",
    explicitId?: string
  ) => {
    const cur = projectRef.current;
    if (!cur) return;
    const isBaseMedia = (c: TimelineClip) =>
      (c.kind === "video" || c.kind === "image") &&
      !c.trackId.startsWith("track-overlay");

    const preferredId = explicitId ?? overlayExtendClipId ?? selectedClipId;
    const currentSel = cur.clips.find((c) => c.id === preferredId);
    let target: TimelineClip | undefined =
      currentSel && !isBaseMedia(currentSel) ? currentSel : undefined;
    if (!target) {
      const now = currentSecRef.current;
      target =
        cur.clips.find(
          (c) =>
            !isBaseMedia(c) &&
            now >= c.startSec &&
            now <= c.startSec + c.durationSec
        ) ?? cur.clips.find((c) => !isBaseMedia(c));
    }
    if (!target) {
      setStatusNote("Add an overlay image or video first to extend");
      return;
    }

    const baseClips = cur.clips.filter(isBaseMedia);
    const fullMainEnd = Math.max(
      cur.meta.durationSec,
      ...baseClips.map((c) => Number((c.startSec + c.durationSec).toFixed(2))),
      0.5
    );

    const oldEnd = Math.max(0.5, target.startSec + target.durationSec);
    const nextStart =
      direction === "left" || direction === "both" ? 0 : target.startSec;
    const nextEnd =
      direction === "right" || direction === "both"
        ? Math.max(oldEnd, fullMainEnd)
        : oldEnd;
    const nextDuration = Math.max(0.5, Number((nextEnd - nextStart).toFixed(2)));

    const targetId = target.id;
    setSelectedClipId(targetId);
    commitProject((prev) => ({
      ...prev,
      clips: prev.clips.map((c) =>
        c.id === targetId
          ? {
              ...c,
              startSec: nextStart,
              durationSec: nextDuration,
              ...(direction === "left" || direction === "both"
                ? { trimInSec: 0 }
                : {}),
            }
          : c
      ),
    }));
    setStatusNote(
      direction === "left"
        ? `Extended "${target.name}" to extreme left (0.0s)`
        : direction === "right"
          ? `Extended "${target.name}" to extreme right (${nextEnd.toFixed(1)}s)`
          : `Extended "${target.name}" across full video (0.0s – ${nextEnd.toFixed(1)}s)`
    );
  };

  const handleOverlayFileUpload = async (file: File) => {
    setUploading(true);
    setUploadProgress(0);
    setStatusNote(`Uploading overlay ${file.name}...`);
    try {
      const isVideoFile = detectMediaKind(file) === "video";
      const uploader = isVideoFile ? uploadVideoToR2 : uploadFileToCloudinary;
      const [localDur, res] = await Promise.all([
        getLocalMediaDuration(file),
        uploader({
          file,
          onProgress: (pct) => {
            setUploadProgress(pct);
            setStatusNote(
              `Uploading overlay ${file.name}${isVideoFile ? " to R2" : ""}... ${pct}%`
            );
          },
        }),
      ]);
      if (isVideoFile && res.secureUrl) {
        const localBlobUrl = URL.createObjectURL(file);
        setLocalMediaOverrides((prev) => ({
          ...prev,
          [res.secureUrl]: localBlobUrl,
        }));
      }
      addOverlayClip(
        res.kind === "video" ? "video" : "image",
        res.secureUrl,
        file.name,
        localDur ?? res.durationSec ?? 5
      );
    } catch (err) {
      setStatusNote(
        err instanceof Error ? err.message : "Overlay upload failed"
      );
    } finally {
      setUploading(false);
    }
  };

  const openSplitOptions = useCallback(() => {
    const cur = projectRef.current;
    if (!cur || cur.clips.length === 0) {
      setStatusNote("Import a video or add a clip first to split/trim");
      return;
    }
    const target =
      (selectedClipId
        ? cur.clips.find((c) => c.id === selectedClipId)
        : undefined) ??
      cur.clips.find(
        (c) =>
          (c.kind === "video" || c.kind === "image" || c.kind === "audio") &&
          currentSec >= c.startSec &&
          currentSec <= c.startSec + c.durationSec
      ) ??
      cur.clips.find(
        (c) => c.kind === "video" || c.kind === "image" || c.kind === "audio"
      ) ??
      cur.clips[0];

    if (!target) return;
    setSelectedClipId(target.id);
    const minSplit = Number((target.startSec + 0.3).toFixed(2));
    const maxSplit = Number((target.startSec + target.durationSec - 0.3).toFixed(2));
    const mid = Number((target.startSec + target.durationSec / 2).toFixed(2));
    const initial =
      currentSec > minSplit && currentSec < maxSplit
        ? Number(currentSec.toFixed(2))
        : mid;
    setSplitTimeInput(initial);
    setShowSplitModal(true);
  }, [selectedClipId, currentSec]);

  const handleSplitAtPlayhead = useCallback(() => {
    const cur = projectRef.current;
    if (!cur) return;
    const isSplittableAtPlayhead = (c: TimelineClip) =>
      !c.locked &&
      currentSec > c.startSec + 0.15 &&
      currentSec < c.startSec + c.durationSec - 0.15;

    const selected = selectedClipId
      ? cur.clips.find((c) => c.id === selectedClipId)
      : undefined;

    const target =
      (selected && isSplittableAtPlayhead(selected) ? selected : undefined) ??
      cur.clips.find(
        (c) =>
          (c.kind === "video" || c.kind === "image" || c.kind === "audio") &&
          isSplittableAtPlayhead(c)
      ) ??
      cur.clips.find(isSplittableAtPlayhead);

    if (!target) {
      setStatusNote("Move the red line inside a clip to split");
      return;
    }
    commitProject((prev) => splitClipAtTime(prev, target.id, currentSec));
    setShowSegmentDeleteBar(true);
    setStatusNote(`Split "${target.name}" at ${currentSec.toFixed(1)}s — delete ya trim karein`);
  }, [commitProject, currentSec, selectedClipId, setStatusNote]);

  useEffect(() => {
    splitSelectedAtPlayheadRef.current = handleSplitAtPlayhead;
  }, [handleSplitAtPlayhead]);

  const handleRenderMp4 = async (quality: ExportQuality = exportQuality) => {
    if (!videoProjectId || !project) return;
    setShowExportQuality(false);
    setRendering(true);
    setDownloadMp4Url(null);
    setRenderStatus(`Saving & queueing ${quality} MP4 render...`);
    try {
      const saved = await saveToServer(project, true);
      if (!saved) {
        setRenderStatus("Save failed — could not start MP4 render");
        setRendering(false);
        return;
      }
      const res = await fetch(`/api/video-projects/${videoProjectId}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quality }),
      });
      const rawText = await res.text();
      let data: {
        error?: string;
        job?: { id: string; status: string };
      } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        setRenderStatus(
          `Render API error (${res.status}): ${rawText.slice(0, 120) || "Invalid server response"}`
        );
        setRendering(false);
        return;
      }
      if (!res.ok || !data.job?.id) {
        setRenderStatus(data.error || `Render failed (${res.status})`);
        setRendering(false);
        return;
      }

      const jobId = data.job.id;
      setRenderStatus(`Rendering MP4 (${jobId.slice(0, 8)}…) 10%`);

      // Poll job status until done or failed (up to 10 minutes)
      let consecutivePollErrors = 0;
      for (let attempt = 0; attempt < 240; attempt++) {
        await new Promise((r) => setTimeout(r, 2500));
        const pollRes = await fetch(`/api/render/${jobId}`);
        if (!pollRes.ok) {
          consecutivePollErrors += 1;
          if (consecutivePollErrors >= 3) {
            const errBody = (await pollRes.json().catch(() => ({}))) as {
              error?: string;
            };
            setRenderStatus(
              errBody.error || `Render status check failed (${pollRes.status})`
            );
            setRendering(false);
            return;
          }
          continue;
        }
        consecutivePollErrors = 0;
        const pollData = (await pollRes.json()) as {
          job?: {
            status?: string;
            progress?: number;
            stage?: string;
            errorMessage?: string | null;
          };
          export?: { downloadUrl?: string | null; cloudinaryUrl?: string | null } | null;
        };
        const status = pollData.job?.status;
        const pct = pollData.job?.progress ?? 20;
        const stageLabel = pollData.job?.stage ? ` [${pollData.job.stage}]` : "";
        const readyUrl =
          pollData.export?.downloadUrl || pollData.export?.cloudinaryUrl;
        if ((status === "done" || status === "succeeded") && readyUrl) {
          setDownloadMp4Url(readyUrl);
          setRenderStatus("Video Ready! Click Download MP4");
          setRendering(false);
          const safeName = `${(project.meta.title || "video").replace(/[^a-z0-9_-]+/gi, "_")}.mp4`;
          await downloadToDevice(readyUrl, safeName);
          return;
        }
        if (status === "failed" || status === "cancelled" || status === "error") {
          setRenderStatus(
            pollData.job?.errorMessage || "Cloud render failed — check Render settings"
          );
          setRendering(false);
          return;
        }
        setRenderStatus(
          `Rendering MP4... ${pct}%${stageLabel} (${Math.round(((attempt + 1) * 2.5) / 60 * 10) / 10} min)`
        );
      }
      setRenderStatus("Render still processing — check Archive shortly");
    } catch (err) {
      setRenderStatus(
        err instanceof Error ? `Failed to queue render: ${err.message}` : "Failed to queue render"
      );
    } finally {
      setRendering(false);
    }
  };

  const handleThumbFromFrame = async () => {
    if (!project) return;
    const firstImg = project.clips.find(
      (c) => c.kind === "image" && c.sourceUrl
    );
    await fetch("/api/designs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: legacyProjectId,
        type: "thumbnail",
        ratio: "16:9",
      }),
    });
    setStatusNote(
      firstImg
        ? "Created 16:9 Thumbnail draft — opening Canvas Studio..."
        : "Created 16:9 Thumbnail draft..."
    );
    router.push(`/editor/${legacyProjectId}/design`);
  };

  const selectedClip = useMemo(
    () => project?.clips.find((c) => c.id === selectedClipId) ?? null,
    [project, selectedClipId]
  );

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-950 text-sm text-slate-300">
        Loading Goonj Video Timeline Studio...
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 bg-slate-950 text-slate-200">
        <p className="text-sm text-rose-400">{error ?? "Unable to load timeline"}</p>
        <Link
          href={`/editor/${legacyProjectId}`}
          className="rounded bg-slate-800 px-3 py-1.5 text-xs hover:bg-slate-700"
        >
          Back to Scene Editor
        </Link>
      </div>
    );
  }

  const applySpeed = (clipId: string, nextSpeed: number) => {
    const speed = Math.min(4, Math.max(0.25, Number(nextSpeed.toFixed(2))));
    commitProject((prev) => {
      const target = prev.clips.find((c) => c.id === clipId);
      if (!target) return prev;
      const newDur = durationAfterSpeedChange(
        target.durationSec,
        target.speed,
        speed
      );
      const delta = newDur - target.durationSec;
      const end = target.startSec + target.durationSec;
      return recomputeProjectDuration({
        ...prev,
        clips: prev.clips.map((c) => {
          if (c.id === clipId) return { ...c, speed, durationSec: newDur };
          if (c.trackId === target.trackId && c.startSec >= end - 0.01) {
            return {
              ...c,
              startSec: Number(Math.max(0, c.startSec + delta).toFixed(2)),
            };
          }
          return c;
        }),
      });
    });
    setSpeedDraft(null);
    setStatusNote(`Speed ${speed}x set`);
  };

  const extractAudioFromClip = (src: TimelineClip | null) => {
    if (!src || src.kind !== "video" || !src.sourceUrl) {
      setStatusNote("Timeline par pehle koi video clip select karein");
      return;
    }
    const audioId = `audio-${Date.now().toString(36)}`;
    const audioClip: TimelineClip = {
      ...src,
      id: audioId,
      trackId: "track-music",
      kind: "audio",
      name: `Audio: ${src.name}`.slice(0, 28),
      proxyUrl: src.sourceUrl,
      volume: 1,
      fadeInSec: 0,
      fadeOutSec: 0,
      autoDucking: false,
      transitionIn: "none",
      transitionOut: "none",
      keyframes: [],
      locked: false,
      hidden: false,
    };
    commitProject((prev) =>
      recomputeProjectDuration({
        ...prev,
        tracks: prev.tracks.map((t) =>
          t.id === "track-music" ? { ...t, collapsed: false, muted: false } : t
        ),
        clips: [
          ...prev.clips.map((c) => (c.id === src.id ? { ...c, volume: 0 } : c)),
          audioClip,
        ],
      })
    );
    setSelectedClipId(audioId);
    setStatusNote(
      "Audio extract ho gaya (Music track). Original video mute hai — ab Speed/Volume alag badal sakte hain"
    );
  };

  const toggleMicRecord = async () => {
    if (micRecording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      setMicRecording(false);
      return;
    }
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setStatusNote("Microphone recording is not supported in this browser");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const audioCandidates = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ];
      const mimeType =
        audioCandidates.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
      let recorder: MediaRecorder;
      try {
        recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);
      } catch {
        recorder = new MediaRecorder(stream);
      }
      micChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) micChunksRef.current.push(ev.data);
      };
      recorder.onerror = () => {
        stream.getTracks().forEach((t) => t.stop());
        setMicRecording(false);
        setStatusNote("Voiceover recording failed. Please try again.");
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const actualMime = recorder.mimeType || mimeType || "audio/webm";
        const ext = actualMime.includes("mp4")
          ? "m4a"
          : actualMime.includes("ogg")
            ? "ogg"
            : "webm";
        const blob = new Blob(micChunksRef.current, { type: actualMime });
        if (blob.size === 0) {
          setStatusNote("Voiceover recording was empty. Please record longer.");
          return;
        }
        const file = new File([blob], `voiceover-${Date.now()}.${ext}`, {
          type: actualMime,
        });
        setUploading(true);
        setStatusNote("Uploading voiceover...");
        try {
          const res = await uploadFileToCloudinary({ file });
          const id = `voice-${Date.now().toString(36)}`;
          commitProject((prev) =>
            recomputeProjectDuration({
              ...prev,
              tracks: prev.tracks.map((t) =>
                t.id === "track-voice" ? { ...t, collapsed: false } : t
              ),
              clips: [
                ...prev.clips,
                {
                  id,
                  trackId: "track-voice",
                  kind: "audio",
                  name: "Mic Voiceover",
                  startSec: Number((Math.floor(currentSec * 30) / 30).toFixed(3)),
                  durationSec: res.durationSec ? Math.max(1, res.durationSec) : 5,
                  sourceUrl: res.secureUrl,
                  proxyUrl: res.secureUrl,
                  cloudinaryPublicId: res.publicId,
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
                    width: 100,
                    height: 40,
                    scale: 1,
                    rotation: 0,
                    opacity: 1,
                  },
                  keyframes: [],
                  transitionIn: "none",
                  transitionOut: "none",
                  text: "",
                  fontFamily: "Noto Sans Devanagari",
                  fontSize: 24,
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
            })
          );
          setSelectedClipId(id);
          setStatusNote("Voiceover added to Voiceover track");
        } catch (err) {
          setStatusNote(
            err instanceof Error ? err.message : "Voiceover upload failed"
          );
        } finally {
          setUploading(false);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setMicRecording(true);
      setStatusNote("Recording voiceover... click Stop Mic when done");
    } catch {
      setStatusNote("Microphone permission denied or unavailable");
    }
  };

  const dims = getVideoDimensions(project.meta.ratio);
  const previewMaxH = desktopInspectorOpen ? 430 : 500;
  const previewScale = previewMaxH / dims.height;
  const previewW = Math.round(dims.width * previewScale);
  const previewH = Math.round(dims.height * previewScale);
  const panLimX = ((previewZoom - 1) * previewW) / 2;
  const panLimY = ((previewZoom - 1) * previewH) / 2;
  const panX = Math.max(-panLimX, Math.min(panLimX, previewPan.x));
  const panY = Math.max(-panLimY, Math.min(panLimY, previewPan.y));

  const trackHiddenMap = new Map(project.tracks.map((t) => [t.id, t.hidden]));
  const activeOverlayClips = project.clips
    .filter(
      (c) =>
        (c.kind === "text" ||
          c.kind === "subtitle" ||
          c.kind === "badge" ||
          c.kind === "shape" ||
          c.kind === "blur" ||
          c.kind === "video" ||
          c.kind === "image" ||
          c.trackId.startsWith("track-overlay")) &&
        c.kind !== "audio" &&
        !c.hidden &&
        !trackHiddenMap.get(c.trackId) &&
        currentSec >= c.startSec &&
        currentSec <= c.startSec + c.durationSec
    )
    .sort((a, b) => {
      const rank = (c: TimelineClip) =>
        (c.kind === "video" || c.kind === "image") &&
        !c.trackId.startsWith("track-overlay")
          ? 0
          : 1;
      return rank(a) - rank(b);
    });

  const projectPanel = (
    <ProjectPanel
      title={project.meta.title}
      background={project.meta.background}
      backgroundImage={project.meta.backgroundImage}
      uploading={uploading}
      onTitleChange={(v) => patchMeta({ title: v })}
      onBackgroundChange={(v) => patchMeta({ background: v })}
      onBackgroundImageChange={(v) => patchMeta({ backgroundImage: v })}
      onPickBackgroundFile={handleBackgroundFile}
    />
  );

  const snapCandidates = [
    currentSec,
    ...project.clips.flatMap((c) => [c.startSec, c.startSec + c.durationSec]),
  ];

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100 select-none">
      {/* Top Bar (Compact 1-row) */}
      <header className="flex items-center justify-between gap-1.5 overflow-x-auto whitespace-nowrap border-b border-slate-800 bg-slate-900 px-2 py-1.5 text-[11px]">
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={async () => {
              clearLastEditorRoute();
              await flushSave();
              router.push("/admin");
            }}
            className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 hover:bg-slate-700"
            title="Go to Home Dashboard"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Home</span>
          </button>
          <button
            type="button"
            onClick={() => setShowRecent(true)}
            className="inline-flex items-center gap-1 rounded bg-amber-600/20 px-2.5 py-1 font-semibold text-amber-300 ring-1 ring-amber-500/40 hover:bg-amber-600/30"
            title="Open Your Work Library (50 Recent Saved Projects)"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>Your Work</span>
          </button>
          <select
            value={project.meta.templateId}
            onChange={(e) => {
              const preset = VIDEO_TEMPLATE_PRESETS.find(
                (p) => p.id === e.target.value
              );
              if (!preset) return;
              const TEMPLATE_CLIP_IDS = new Set([
                "badge-1",
                "headline-1",
                "channel-1",
                "location-1",
              ]);
              if (preset.id === "BLANK") {
                commitProject((prev) =>
                  recomputeProjectDuration({
                    ...prev,
                    meta: {
                      ...prev.meta,
                      templateId: "BLANK",
                      accentColor: preset.accentColor,
                      background: preset.background,
                      tickerText: "",
                      location: "",
                      reporter: "",
                      channelName: "",
                    },
                    clips: prev.clips.filter(
                      (c) => !TEMPLATE_CLIP_IDS.has(c.id)
                    ),
                  })
                );
                setStatusNote("Switched to Blank Canvas — all template overlays removed");
                return;
              }
              commitProject((prev) => {
                const starter = buildStarterVideoProject({
                  templateId: preset.id,
                  ratio: prev.meta.ratio,
                  title: prev.meta.title,
                });
                const existingIds = new Set(prev.clips.map((c) => c.id));
                const updatedClips = prev.clips.map((c) =>
                  c.id === "badge-1"
                    ? { ...c, text: preset.badge, bgColor: preset.accentColor }
                    : c
                );
                const missingStarterClips = starter.clips.filter(
                  (c) => !existingIds.has(c.id)
                );
                return recomputeProjectDuration({
                  ...prev,
                  meta: {
                    ...prev.meta,
                    templateId: preset.id,
                    accentColor: preset.accentColor,
                    background: preset.background,
                    channelName: "",
                  },
                  clips: [...updatedClips, ...missingStarterClips],
                });
              });
            }}
            className="max-w-[115px] rounded border border-slate-700 bg-slate-800 px-1.5 py-1 sm:max-w-none"
            aria-label="Template preset"
          >
            {VIDEO_TEMPLATE_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} • {p.name}
              </option>
            ))}
          </select>
          <select
            value={project.meta.ratio}
            onChange={(e) =>
              commitProject((prev) =>
                reframeVideoProject(prev, e.target.value as VideoRatio)
              )
            }
            className="rounded border border-slate-700 bg-slate-800 px-1.5 py-1"
            aria-label="Aspect ratio"
          >
            <option value="9:16">9:16</option>
            <option value="16:9">16:9</option>
            <option value="1:1">1:1</option>
          </select>
          <input
            value={project.meta.title}
            onChange={(e) => patchMeta({ title: e.target.value })}
            placeholder="Video name"
            aria-label="Video name"
            className="hidden w-36 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white sm:block"
          />
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span className="hidden sm:inline text-slate-400 px-1">
            {savingState === "saving"
              ? "Saving..."
              : savingState === "saved"
              ? "Saved"
              : ""}
          </span>
          <button
            type="button"
            onClick={async () => {
              await saveToServer(project, true);
              setStatusNote("Video project saved!");
            }}
            className="inline-flex items-center gap-1 rounded bg-slate-800 px-2.5 py-1 hover:bg-slate-700"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{savingState === "saving" ? "..." : "Save"}</span>
          </button>

          <button
            type="button"
            disabled={rendering}
            onClick={() => setShowExportQuality(true)}
            className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{rendering ? "Rendering..." : "Export MP4"}</span>
          </button>

          {downloadMp4Url && (
            <button
              type="button"
              onClick={() => {
                const safeName = `${(project.meta.title || "video").replace(/[^a-z0-9_-]+/gi, "_")}.mp4`;
                downloadToDevice(downloadMp4Url, safeName);
              }}
              className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-500"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download</span>
            </button>
          )}
        </div>
      </header>

      {/* Upper Stage: Remotion Player + Konva Overlay | Desktop Inspector */}
      <div className="grid min-h-0 grid-cols-1 lg:h-[500px] lg:grid-cols-12 lg:overflow-hidden">
        <div
          className={`relative flex flex-col items-center justify-center bg-slate-950 p-2 lg:h-full lg:overflow-hidden ${
            desktopInspectorOpen ? "lg:col-span-6" : "lg:col-span-12"
          }`}
        >
          <div
            ref={playerStageRef}
            className="relative overflow-hidden rounded-lg shadow-2xl ring-1 ring-slate-800 touch-none overscroll-none"
            style={{ width: previewW, height: previewH, touchAction: "none" }}
          >
            {previewZoom > 1.02 && (
              <button
                type="button"
                onClick={() => {
                  previewZoomRef.current = 1;
                  setPreviewZoom(1);
                  setPreviewPan({ x: 0, y: 0 });
                }}
                className="absolute left-2 top-2 z-30 rounded-full bg-black/70 px-2.5 py-1 text-[10px] font-semibold text-white ring-1 ring-white/25"
              >
                {previewZoom.toFixed(1)}x • Reset
              </button>
            )}
            <div
              style={{
                width: "100%",
                height: "100%",
                transform: `translate(${panX}px, ${panY}px) scale(${previewZoom})`,
                transformOrigin: "center center",
              }}
            >
            {project.clips.length === 0 ? (
              <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-slate-900/90 p-3 text-center">
                <label
                  className="group flex cursor-pointer flex-col items-center gap-2"
                  title="Tap to select Video or Photo from Device Gallery"
                >
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg ring-4 ring-emerald-500/20 transition-transform group-hover:scale-105">
                    <Plus className="h-7 w-7" />
                  </span>
                  <span className="text-xs font-semibold text-white">
                    {uploading
                      ? `Uploading ${uploadProgress}%`
                      : "New Project / Add Video"}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Tap + to open gallery
                  </span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,image/*,video/*"
                    disabled={uploading}
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadMedia(f);
                      e.target.value = "";
                    }}
                  />
                </label>
                <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowRecent(true)}
                    className="inline-flex items-center gap-1 rounded bg-amber-600/25 px-2.5 py-1 text-[10px] font-semibold text-amber-200 ring-1 ring-amber-500/40 hover:bg-amber-600/35"
                  >
                    <FolderOpen className="h-3 w-3 text-amber-300" />
                    Your Work (50)
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNewVideo(true)}
                    className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-700"
                  >
                    <FilePlus2 className="h-3 w-3 text-emerald-400" />
                    Ratio / Preset
                  </button>
                </div>
              </div>
            ) : (
              <>
                <Player
                  ref={playerRef}
                  component={EditorComposition}
                  inputProps={playerInputProps!}
                  durationInFrames={Math.max(
                    30,
                    Math.round(project.meta.durationSec * 30)
                  )}
                  compositionWidth={dims.width}
                  compositionHeight={dims.height}
                  fps={30}
                  style={{ width: previewW, height: previewH }}
                  controls={false}
                  numberOfSharedAudioTags={8}
                  acknowledgeRemotionLicense
                />

                {overlayEditMode && !isPlaying && (
                  <KonvaPlayerOverlay
                    width={dims.width}
                    height={dims.height}
                    displayWidth={previewW}
                    displayHeight={previewH}
                    clips={activeOverlayClips}
                    selectedClipId={selectedClipId}
                    cropMode={cropMode}
                    onSelectClip={(id, focusText) => {
                      if (id !== selectedClipId) setCropMode(false);
                      selectClip(id, !!focusText, !!focusText);
                    }}
                    onUpdateClipTransform={(id, t) => {
                      const target = project.clips.find((c) => c.id === id);
                      if (!target) return;
                      const patch: Partial<TimelineClip> = {
                        transform: { ...target.transform, ...t },
                      };
                      if (
                        (target.kind === "text" ||
                          target.kind === "subtitle" ||
                          target.kind === "badge") &&
                        typeof t.height === "number" &&
                        target.transform.height > 0 &&
                        Math.abs(t.height - target.transform.height) > 2
                      ) {
                        const ratio = t.height / Math.max(24, target.transform.height);
                        patch.fontSize = Math.max(
                          14,
                          Math.min(180, Math.round((target.fontSize || 36) * ratio))
                        );
                      }
                      updateClip(id, patch);
                    }}
                    onUpdateClipCrop={(id, crop) => updateClip(id, crop)}
                  />
                )}
                {selectedClip?.trackId.startsWith("track-overlay") &&
                  selectedClip?.kind === "video" && (
                    <button
                      type="button"
                      onClick={togglePlay}
                      className="absolute right-2 bottom-2 z-20 inline-flex items-center gap-1 rounded-full bg-black/75 px-3 py-1.5 text-[11px] font-semibold text-white shadow-lg ring-1 ring-white/25 backdrop-blur hover:bg-blue-600"
                      title="Play / Pause overlay video preview"
                    >
                      {isPlaying ? (
                        <Pause className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current" />
                      )}
                      {isPlaying ? "Pause" : "Play Overlay"}
                    </button>
                  )}
              </>
            )}
            </div>
          </div>

          {/* Slim Transport Row */}
          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2 text-xs">
            <button
              type="button"
              onClick={togglePlay}
              className="inline-flex h-8 items-center gap-1 rounded-full bg-blue-600 px-3.5 font-semibold text-white hover:bg-blue-500"
            >
              {isPlaying ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              {isPlaying ? "Pause" : "Play"}
            </button>
            <span className="font-mono text-[11px] text-slate-300">
              {project.clips.length === 0
                ? "0.0s / 0.0s"
                : `${currentSec.toFixed(1)}s / ${project.meta.durationSec.toFixed(1)}s`}
            </span>
            <button
              type="button"
              onClick={undo}
              disabled={historyIdx <= 0}
              className="inline-flex h-8 items-center justify-center rounded-full bg-slate-800 px-2.5 text-slate-200 hover:bg-slate-700 disabled:opacity-40"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={historyIdx >= history.length - 1}
              className="inline-flex h-8 items-center justify-center rounded-full bg-slate-800 px-2.5 text-slate-200 hover:bg-slate-700 disabled:opacity-40"
              title="Redo (Ctrl+Y)"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <div className="inline-flex h-8 items-center rounded-full bg-slate-800 px-1 text-[11px] text-slate-200">
              <button
                type="button"
                onClick={() => {
                  const nz = Math.max(1, Number((previewZoom - 0.25).toFixed(2)));
                  previewZoomRef.current = nz;
                  setPreviewZoom(nz);
                  if (nz <= 1.02) setPreviewPan({ x: 0, y: 0 });
                }}
                className="px-1.5 py-1 hover:text-white"
                title="Zoom Out Preview (Ctrl+Wheel)"
              >
                -
              </button>
              <span className="px-1 font-mono text-[10px] text-slate-300">
                {Math.round(previewZoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => {
                  const nz = Math.min(4, Number((previewZoom + 0.25).toFixed(2)));
                  previewZoomRef.current = nz;
                  setPreviewZoom(nz);
                }}
                className="px-1.5 py-1 hover:text-white"
                title="Zoom In Preview (Ctrl+Wheel)"
              >
                +
              </button>
            </div>
            {!desktopInspectorOpen && (
              <button
                type="button"
                onClick={() => setDesktopInspectorOpen(true)}
                className="hidden lg:inline-flex h-8 items-center gap-1 rounded-full bg-sky-700/80 px-3 font-medium text-white hover:bg-sky-600"
                title="Open Editing Options"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Options
              </button>
            )}
          </div>

          {(statusNote || renderStatus) && (
            <div className="mt-1.5 rounded bg-slate-900 px-3 py-1 text-[11px] text-amber-300 ring-1 ring-slate-800">
              {renderStatus || statusNote}
            </div>
          )}
        </div>

        {/* Desktop Right Inspector */}
        {desktopInspectorOpen && (
        <aside className="hidden lg:flex lg:col-span-6 lg:h-full flex-col overflow-hidden border-l border-slate-800 bg-slate-900/70">
          <div className="flex shrink-0 items-center justify-between border-b border-slate-800 bg-slate-950/80 px-3 py-1.5 text-[11px]">
            <span className="font-semibold text-slate-300">
              {selectedClip ? `Editing: ${selectedClip.name}` : "Editing Options & Project"}
            </span>
            <button
              type="button"
              onClick={() => setDesktopInspectorOpen(false)}
              className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-slate-300 hover:bg-slate-700 hover:text-white"
              title="Close options for full-screen preview"
            >
              <X className="h-3.5 w-3.5" />
              Close
            </button>
          </div>
          <ClipInspector
            clip={selectedClip}
            currentSec={currentSec}
            textFocusTick={textFocusTick}
            bgTolerance={bgTolerance}
            onBgToleranceChange={setBgTolerance}
            onRemoveBackground={(mode) => handleRemoveBackground(selectedClip, mode)}
            bgBusy={bgBusy}
            projectPanel={projectPanel}
            onUpdate={(patch) =>
              selectedClip && updateClip(selectedClip.id, patch)
            }
            onSplit={() =>
              selectedClip &&
              commitProject((prev) =>
                splitClipAtTime(prev, selectedClip.id, currentSec)
              )
            }
            onDuplicate={() =>
              selectedClip &&
              commitProject((prev) => duplicateClip(prev, selectedClip.id))
            }
            onDelete={(ripple) => {
              if (!selectedClip) return;
              commitProject((prev) =>
                deleteClip(prev, selectedClip.id, ripple)
              );
              setSelectedClipId(null);
            }}
          />
        </aside>
        )}
      </div>

      {/* Multi-track Timeline (Touch + Mouse wheel zoom & Shift+Wheel horizontal scroll) */}
      <div
        ref={timelineScrollRef}
        className="relative h-[190px] flex-1 overflow-auto bg-slate-950"
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            setPxPerSec((z) =>
              Math.min(100, Math.max(16, Math.round(z - e.deltaY * 0.1)))
            );
          } else if (e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.currentTarget.scrollLeft += e.deltaY;
          }
        }}
        onTouchMove={(e) => {
          if (e.touches.length === 2) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            const dist = Math.hypot(dx, dy);
            if (pinchDistRef.current !== null) {
              const delta = dist - pinchDistRef.current;
              setPxPerSec((z) =>
                Math.min(100, Math.max(16, Math.round(z + delta * 0.15)))
              );
            }
            pinchDistRef.current = dist;
          }
        }}
        onTouchEnd={() => {
          pinchDistRef.current = null;
        }}
      >
        <div
          className="relative min-w-full"
          style={{
            width: Math.max(
              900,
              Math.round((project.meta.durationSec + 4) * pxPerSec + 480)
            ),
          }}
        >
          {/* Ruler */}
          <div
            className="touch-none sticky top-0 z-20 flex h-7 border-b border-slate-800 bg-slate-900 cursor-pointer"
            onPointerDown={(e) => {
              const el = e.currentTarget;
              el.setPointerCapture(e.pointerId);
              const seekFrom = (clientX: number) => {
                const rect = el.getBoundingClientRect();
                const x = clientX - rect.left - 144;
                seekToSec(Math.max(0, x / pxPerSec));
              };
              seekFrom(e.clientX);
              const onMove = (ev: PointerEvent) => seekFrom(ev.clientX);
              const onUp = () => {
                el.removeEventListener("pointermove", onMove);
                el.removeEventListener("pointerup", onUp);
                el.removeEventListener("pointercancel", onUp);
              };
              el.addEventListener("pointermove", onMove);
              el.addEventListener("pointerup", onUp);
              el.addEventListener("pointercancel", onUp);
            }}
          >
            <div className="sticky left-0 z-30 w-36 shrink-0 border-r border-slate-800 bg-slate-900 px-2 py-1 text-[11px] font-semibold text-slate-400">
              Tracks
            </div>
            <div className="relative flex-1">
              {Array.from({
                length: Math.ceil(project.meta.durationSec) + 2,
              }).map((_, sec) => (
                <div
                  key={sec}
                  style={{ left: sec * pxPerSec }}
                  className="absolute top-0 h-full border-l border-slate-700/60 pl-1 text-[10px] font-mono text-slate-400"
                >
                  {sec}s
                </div>
              ))}
            </div>
          </div>

          {/* Marked Start/End Cut Selection Box */}
          {cutMarkStart !== null && cutMarkEnd === null && (
            <div
              style={{ left: 144 + cutMarkStart * pxPerSec }}
              className="pointer-events-none absolute top-0 bottom-0 z-25 w-0.5 bg-amber-400"
            >
              <span className="ml-1 inline-block rounded bg-amber-500 px-1.5 py-0.5 text-[9px] font-bold text-slate-950 whitespace-nowrap">
                START {cutMarkStart.toFixed(1)}s
              </span>
            </div>
          )}
          {cutMarkStart !== null && cutMarkEnd !== null && (
            <div
              style={{
                left: 144 + Math.min(cutMarkStart, cutMarkEnd) * pxPerSec,
                width: Math.max(
                  6,
                  Math.abs(cutMarkEnd - cutMarkStart) * pxPerSec
                ),
              }}
              className="pointer-events-none absolute top-0 bottom-0 z-25 border-x-2 border-rose-400 bg-rose-500/30"
            >
              <span className="inline-block rounded-br bg-rose-600 px-1.5 py-0.5 text-[9px] font-bold text-white whitespace-nowrap shadow">
                CUT {Math.min(cutMarkStart, cutMarkEnd).toFixed(1)}s–
                {Math.max(cutMarkStart, cutMarkEnd).toFixed(1)}s (
                {Math.abs(cutMarkEnd - cutMarkStart).toFixed(1)}s)
              </span>
            </div>
          )}

          {/* Hold-to-Cut Range Highlight */}
          {holdTrimRange && holdTrimRange.endSec > holdTrimRange.startSec && (
            <div
              style={{
                left: 144 + holdTrimRange.startSec * pxPerSec,
                width: Math.max(
                  4,
                  (holdTrimRange.endSec - holdTrimRange.startSec) * pxPerSec
                ),
              }}
              className="pointer-events-none absolute top-0 bottom-0 z-20 border-x-2 border-amber-400 bg-rose-500/35"
            />
          )}

          {/* Playhead Line */}
          <div
            style={{ left: 144 + currentSec * pxPerSec }}
            className="pointer-events-none absolute top-0 bottom-0 z-30 w-0.5 bg-rose-500"
          >
            <div className="h-3 w-3 -translate-x-[5px] rounded-b bg-rose-500" />
          </div>

          {/* Track Rows */}
          {project.tracks.map((track) => {
            const trackClips = project.clips.filter(
              (c) => c.trackId === track.id
            );
            return (
              <div
                key={track.id}
                className={`flex border-b border-slate-800/70 ${
                  track.collapsed ? "h-6" : "h-9"
                }`}
              >
                {/* Track Header */}
                <div className="sticky left-0 z-10 flex w-36 shrink-0 items-center justify-between border-r border-slate-800 bg-slate-900/95 px-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      commitProject((prev) => ({
                        ...prev,
                        tracks: prev.tracks.map((t) =>
                          t.id === track.id
                            ? { ...t, collapsed: !t.collapsed }
                            : t
                        ),
                      }))
                    }
                    className="flex min-w-0 items-center gap-1 truncate text-left font-medium text-slate-200"
                  >
                    {track.collapsed ? (
                      <ChevronRight className="h-3 w-3 shrink-0" />
                    ) : (
                      <ChevronDown className="h-3 w-3 shrink-0" />
                    )}
                    <span className="truncate">{track.name}</span>
                  </button>
                  <div className="hidden items-center gap-1">
                    {(track.type === "video" ||
                      track.type === "overlay" ||
                      track.type === "audio-voice" ||
                      track.type === "audio-music") && (
                      <button
                        type="button"
                        onClick={() =>
                          commitProject((prev) => ({
                            ...prev,
                            tracks: prev.tracks.map((t) =>
                              t.id === track.id ? { ...t, muted: !t.muted } : t
                            ),
                          }))
                        }
                        title={track.muted ? "Unmute track" : "Mute track"}
                        className="p-0.5 text-slate-400 hover:text-white"
                      >
                        {track.muted ? (
                          <VolumeX className="h-3 w-3 text-rose-400" />
                        ) : (
                          <Volume2 className="h-3 w-3" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        commitProject((prev) => ({
                          ...prev,
                          tracks: prev.tracks.map((t) =>
                            t.id === track.id ? { ...t, hidden: !t.hidden } : t
                          ),
                        }))
                      }
                      className="p-0.5 text-slate-400 hover:text-white"
                    >
                      {track.hidden ? (
                        <EyeOff className="h-3 w-3 text-amber-400" />
                      ) : (
                        <Eye className="h-3 w-3" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        commitProject((prev) => ({
                          ...prev,
                          tracks: prev.tracks.map((t) =>
                            t.id === track.id ? { ...t, locked: !t.locked } : t
                          ),
                        }))
                      }
                      className="p-0.5 text-slate-400 hover:text-white"
                    >
                      {track.locked ? (
                        <Lock className="h-3 w-3 text-amber-400" />
                      ) : (
                        <Unlock className="h-3 w-3" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Track Clips Lane */}
                <div
                  onClick={(e) => {
                    if (e.target !== e.currentTarget) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    seekToSec(Math.max(0, (e.clientX - rect.left) / pxPerSec));
                    if (track.id.startsWith("track-overlay")) {
                      setOverlayTab("image");
                      setShowOverlayModal(true);
                    }
                  }}
                  className="relative flex-1 bg-slate-950/60"
                >
                  {track.collapsed && trackClips.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        commitProject((prev) => ({
                          ...prev,
                          tracks: prev.tracks.map((t) =>
                            t.id === track.id ? { ...t, collapsed: false } : t
                          ),
                        }))
                      }
                      className="px-3 py-1.5 text-[11px] text-sky-400 hover:underline"
                    >
                      {trackClips.length} clip(s) hidden — tap to expand
                    </button>
                  )}
                  {!track.collapsed &&
                    track.id === "track-video" &&
                    trackClips.length === 0 && (
                      <label className="absolute top-1.5 bottom-1.5 left-2 inline-flex cursor-pointer items-center gap-1.5 rounded border border-dashed border-emerald-500/60 bg-emerald-950/40 px-3 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-900/50">
                        <Plus className="h-3.5 w-3.5" />
                        <span>
                          {uploading
                            ? `Uploading ${uploadProgress}%`
                            : "Tap + to Add Video / Photo"}
                        </span>
                        <input
                          type="file"
                          accept="video/mp4,video/webm,video/quicktime,image/*,video/*"
                          disabled={uploading}
                          className="sr-only"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleUploadMedia(f);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    )}
                  {!track.collapsed &&
                    trackClips.map((clip) => {
                      const isSel = clip.id === selectedClipId;
                      const widthPx = Math.max(28, clip.durationSec * pxPerSec);
                      const leftPx = clip.startSec * pxPerSec;

                      const isOverlayTimelineClip =
                        clip.trackId.startsWith("track-overlay") ||
                        clip.kind === "text" ||
                        clip.kind === "subtitle" ||
                        clip.kind === "badge" ||
                        clip.kind === "shape";
                      const isTextOrSub =
                        clip.kind === "text" ||
                        clip.kind === "subtitle" ||
                        clip.kind === "badge";

                      return (
                        <div
                          key={clip.id}
                          style={{ left: leftPx, width: widthPx }}
                          onClick={() => {
                            if (dragMovedRef.current) return;
                            selectClip(clip.id, false, false);
                            if (isOverlayTimelineClip) {
                              const now = Date.now();
                              const prevTap = lastOverlayTapRef.current;
                              if (
                                prevTap &&
                                prevTap.clipId === clip.id &&
                                now - prevTap.time < 450
                              ) {
                                lastOverlayTapRef.current = null;
                                typingInputRef.current?.blur();
                                setTypingClipId(null);
                                setOverlayExtendClipId(clip.id);
                                setStatusNote(
                                  `Extend ready for "${clip.name}" — Left (⇤), Right (⇥) ya Edit dabayein`
                                );
                              } else {
                                lastOverlayTapRef.current = {
                                  clipId: clip.id,
                                  time: now,
                                };
                                if (
                                  overlayExtendClipId &&
                                  overlayExtendClipId !== clip.id
                                ) {
                                  setOverlayExtendClipId(null);
                                }
                                if (isTextOrSub) {
                                  flushSync(() => {
                                    setShowTextStyleClipId(null);
                                    setTypingClipId(clip.id);
                                  });
                                  typingInputRef.current?.focus();
                                } else {
                                  setTypingClipId(null);
                                }
                              }
                            } else {
                              setOverlayExtendClipId(null);
                              setTypingClipId(null);
                            }
                          }}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            if (isOverlayTimelineClip) {
                              selectClip(clip.id, false, false);
                              setTypingClipId(null);
                              setOverlayExtendClipId(clip.id);
                              setStatusNote(
                                `Extend ready for "${clip.name}" — Left (⇤) ya Right (⇥) arrow dabayein`
                              );
                            } else {
                              selectClip(clip.id, true);
                            }
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            selectClip(clip.id, false, false);
                            setCtxMenu({
                              x: e.clientX,
                              y: e.clientY,
                              clipId: clip.id,
                            });
                          }}
                          onPointerDown={(e) => {
                            dragMovedRef.current = false;
                            if (e.button !== 0) return;
                            if (track.locked || clip.locked) return;
                            const startX = e.clientX;
                            const origStart = clip.startSec;
                            const el = e.currentTarget;
                            el.setPointerCapture(e.pointerId);

                            const onMove = (ev: PointerEvent) => {
                              if (!dragMovedRef.current) {
                                if (Math.abs(ev.clientX - startX) <= 10) return;
                                dragMovedRef.current = true;
                              }
                              const rawStart = Math.max(
                                0,
                                origStart + (ev.clientX - startX) / pxPerSec
                              );
                              const finalStart = snapEnabled
                                ? snapTime(rawStart, snapCandidates).snappedSec
                                : Number(rawStart.toFixed(2));
                              const cur = projectRef.current;
                              if (!cur) return;
                              const next = {
                                ...cur,
                                clips: cur.clips.map((c) =>
                                  c.id === clip.id
                                    ? { ...c, startSec: finalStart }
                                    : c
                                ),
                              };
                              projectRef.current = next;
                              setProject(next);
                            };
                            const onUp = () => {
                              el.removeEventListener("pointermove", onMove);
                              el.removeEventListener("pointerup", onUp);
                              el.removeEventListener("pointercancel", onUp);
                              if (dragMovedRef.current) {
                                commitProject((prev) => recomputeProjectDuration(prev));
                              }
                            };
                            el.addEventListener("pointermove", onMove);
                            el.addEventListener("pointerup", onUp);
                            el.addEventListener("pointercancel", onUp);
                          }}
                          className={`touch-none absolute top-1.5 bottom-1.5 flex items-center justify-between overflow-hidden rounded px-2 text-[11px] font-medium cursor-grab active:cursor-grabbing ${
                            clip.kind === "audio"
                              ? "bg-emerald-800/80 text-emerald-100"
                              : clip.kind === "text" || clip.kind === "badge"
                              ? "bg-purple-800/80 text-purple-100"
                              : clip.kind === "blur"
                              ? "bg-amber-800/80 text-amber-100"
                              : clip.kind === "subtitle"
                              ? "bg-sky-800/80 text-sky-100"
                              : "bg-blue-800/80 text-blue-100"
                          } ${isSel ? "ring-2 ring-white" : "ring-1 ring-white/20"}`}
                        >
                          {/* 44px touch-friendly left trim handle */}
                          <div
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              if (track.locked || clip.locked) return;
                              const startX = e.clientX;
                              const origStart = clip.startSec;
                              const el = e.currentTarget;
                              el.setPointerCapture(e.pointerId);
                              const onMove = (ev: PointerEvent) => {
                                const nextStart =
                                  origStart + (ev.clientX - startX) / pxPerSec;
                                const cur = projectRef.current;
                                if (!cur) return;
                                const next = trimClip(cur, clip.id, "start", nextStart);
                                projectRef.current = next;
                                setProject(next);
                              };
                              const onUp = () => {
                                el.removeEventListener("pointermove", onMove);
                                el.removeEventListener("pointerup", onUp);
                                el.removeEventListener("pointercancel", onUp);
                                commitProject((prev) => prev);
                              };
                              el.addEventListener("pointermove", onMove);
                              el.addEventListener("pointerup", onUp);
                              el.addEventListener("pointercancel", onUp);
                            }}
                            className="touch-none -ml-2 flex h-full w-6 shrink-0 cursor-ew-resize items-center justify-center bg-black/30 hover:bg-white/30"
                            title="Trim Start"
                          >
                            <div className="h-4 w-0.5 bg-white/80" />
                          </div>

                          <span className="truncate px-1">
                            {clip.text || clip.name}
                          </span>

                          {!track.locked && !clip.locked && (
                            <button
                              type="button"
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                commitProject((prev) =>
                                  deleteClip(prev, clip.id, true)
                                );
                                if (selectedClipId === clip.id) {
                                  setSelectedClipId(null);
                                }
                                setStatusNote(`Removed "${clip.name}"`);
                              }}
                              className="mr-1 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-black/40 text-white/80 hover:bg-rose-600 hover:text-white"
                              title={`Delete ${clip.name}`}
                            >
                              ×
                            </button>
                          )}

                          {/* 44px touch-friendly right trim handle */}
                          <div
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              if (track.locked || clip.locked) return;
                              const startX = e.clientX;
                              const origEnd = clip.startSec + clip.durationSec;
                              const el = e.currentTarget;
                              el.setPointerCapture(e.pointerId);
                              const onMove = (ev: PointerEvent) => {
                                const nextEnd =
                                  origEnd + (ev.clientX - startX) / pxPerSec;
                                const cur = projectRef.current;
                                if (!cur) return;
                                const next = trimClip(cur, clip.id, "end", nextEnd);
                                projectRef.current = next;
                                setProject(next);
                              };
                              const onUp = () => {
                                el.removeEventListener("pointermove", onMove);
                                el.removeEventListener("pointerup", onUp);
                                el.removeEventListener("pointercancel", onUp);
                                commitProject((prev) => prev);
                              };
                              el.addEventListener("pointermove", onMove);
                              el.addEventListener("pointerup", onUp);
                              el.addEventListener("pointercancel", onUp);
                            }}
                            className="touch-none -mr-2 flex h-full w-6 shrink-0 cursor-ew-resize items-center justify-center bg-black/30 hover:bg-white/30"
                            title="Trim End"
                          >
                            <div className="h-4 w-0.5 bg-white/80" />
                          </div>
                        </div>
                      );
                    })}
                  {!track.collapsed &&
                    track.id === "track-video" &&
                    (() => {
                      const lastEnd = trackClips.reduce(
                        (acc, c) => Math.max(acc, c.startSec + c.durationSec),
                        0
                      );
                      return trackClips.map((clip) => {
                        const end = clip.startSec + clip.durationSec;
                        const isLast = end >= lastEnd - 0.01;
                        return (
                          <button
                            key={`ins-${clip.id}`}
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (uploading) return;
                              insertAtSecRef.current = Number(end.toFixed(2));
                              insertInputRef.current?.click();
                            }}
                            style={{
                              left: isLast
                                ? end * pxPerSec + 8
                                : end * pxPerSec - 14,
                            }}
                            className="absolute top-1/2 z-20 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-white text-slate-900 shadow-lg ring-2 ring-slate-900 hover:bg-emerald-300"
                            title="Yahan video / photo add karein"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        );
                      });
                    })()}
                  {!track.collapsed &&
                    (track.id.startsWith("track-overlay") ||
                      track.id === "track-music" ||
                      track.id === "track-voice") && (
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (uploading) return;
                          const input = trackAddInputRef.current;
                          if (!input) return;
                          trackAddTargetRef.current = track.id;
                          input.accept = track.id.startsWith("track-overlay")
                            ? "image/*,video/*"
                            : "audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac,.webm";
                          input.click();
                        }}
                        style={{
                          left:
                            trackClips.reduce(
                              (acc, c) => Math.max(acc, c.startSec + c.durationSec),
                              0
                            ) *
                              pxPerSec +
                            8,
                        }}
                        className="absolute top-1/2 z-20 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-white text-slate-900 shadow-lg ring-2 ring-slate-900 hover:bg-emerald-300"
                        title="Gallery se import karein"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sticky Bottom Horizontal Scrollable Icon Action Bar (Most-Used First) */}
      <div className="sticky bottom-0 z-40 border-t border-slate-800 bg-slate-900/95 backdrop-blur">
        <input
          ref={trackAddInputRef}
          type="file"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            const target = trackAddTargetRef.current;
            trackAddTargetRef.current = null;
            e.target.value = "";
            if (!f || !target) return;
            if (target.startsWith("track-overlay")) handleOverlayFileUpload(f);
            else handleUploadMedia(f, undefined, target);
          }}
        />
        {/* Live Text & Subtitle Typing Bar (auto-opens keyboard on mobile) */}
        {typingClipId &&
          !showSpeedSheet &&
          !showTextStyleClipId &&
          project.clips.some((c) => c.id === typingClipId) && (
            <div className="absolute bottom-full left-0 right-0 z-40 flex items-center gap-2 border-t border-sky-500/40 bg-slate-900/95 px-2.5 py-2 text-xs shadow-2xl">
              <textarea
                ref={typingInputRef}
                autoFocus
                rows={2}
                value={
                  project.clips.find((c) => c.id === typingClipId)?.text ?? ""
                }
                onFocus={(e) => {
                  const v = e.target.value;
                  if (v === "यहाँ टेक्स्ट लिखें" || v === "यहाँ सबटाइटल लिखें") {
                    updateClip(typingClipId, { text: "" });
                  }
                }}
                onChange={(e) =>
                  updateClip(typingClipId, { text: e.target.value })
                }
                placeholder="Yahan text ya subtitle type karein..."
                className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
              <div className="flex shrink-0 flex-col gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowTextStyleClipId(typingClipId);
                    setTypingClipId(null);
                  }}
                  className="rounded-lg bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-violet-500"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setTypingClipId(null)}
                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                >
                  Done
                </button>
              </div>
            </div>
          )}

        {/* Text & Subtitle Style Panel (Color, Font, With/Without Background) */}
        {showTextStyleClipId &&
          project.clips.some((c) => c.id === showTextStyleClipId) && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setShowTextStyleClipId(null)}
              />
              <div className="absolute bottom-full left-0 right-0 z-50 space-y-2.5 border-t border-violet-500/40 bg-slate-900 p-3 text-xs shadow-2xl">
                {(() => {
                  const sc = project.clips.find(
                    (c) => c.id === showTextStyleClipId
                  );
                  if (!sc) return null;
                  const hasBg =
                    Boolean(sc.bgColor) && sc.bgColor !== "transparent";
                  return (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-violet-300">
                          Edit {sc.name} (Color • Font • Background)
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowTextStyleClipId(null)}
                          className="rounded bg-slate-800 px-2.5 py-1 text-slate-200 hover:bg-slate-700"
                        >
                          Done
                        </button>
                      </div>

                      <input
                        type="text"
                        value={sc.text}
                        onChange={(e) =>
                          updateClip(sc.id, { text: e.target.value })
                        }
                        placeholder="Type text..."
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
                      />

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {/* Font Family */}
                        <label className="block space-y-1">
                          <span className="text-[11px] text-slate-400">
                            Font Style
                          </span>
                          <select
                            value={sc.fontFamily}
                            onChange={(e) =>
                              updateClip(sc.id, { fontFamily: e.target.value })
                            }
                            className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
                          >
                            {[
                              "Noto Sans Devanagari",
                              "Mukta",
                              "Hind",
                              "Rozha One",
                              "Kalam",
                              "Poppins",
                              "Montserrat",
                              "Inter",
                            ].map((f) => (
                              <option key={f} value={f}>
                                {f}
                              </option>
                            ))}
                          </select>
                        </label>

                        {/* Text Color */}
                        <div className="space-y-1">
                          <span className="block text-[11px] text-slate-400">
                            Text Color
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {[
                              "#FFFFFF",
                              "#FACC15",
                              "#EF4444",
                              "#38BDF8",
                              "#22C55E",
                              "#000000",
                            ].map((col) => (
                              <button
                                key={col}
                                type="button"
                                onClick={() => updateClip(sc.id, { fill: col })}
                                style={{ backgroundColor: col }}
                                className={`h-6 w-6 rounded-full border-2 ${
                                  sc.fill.toLowerCase() === col.toLowerCase()
                                    ? "border-violet-400 scale-110"
                                    : "border-slate-600"
                                }`}
                                title={`Text color ${col}`}
                              />
                            ))}
                            <input
                              type="color"
                              value={sc.fill || "#FFFFFF"}
                              onChange={(e) =>
                                updateClip(sc.id, { fill: e.target.value })
                              }
                              className="h-6 w-8 cursor-pointer rounded border border-slate-700 bg-slate-950"
                              title="Custom text color"
                            />
                          </div>
                        </div>
                      </div>

                      {/* With / Without Background */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] text-slate-400">
                          Background:
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateClip(sc.id, {
                              bgColor:
                                sc.bgColor && sc.bgColor !== "transparent"
                                  ? sc.bgColor
                                  : "#000000",
                            })
                          }
                          className={`rounded-lg px-2.5 py-1 font-semibold ${
                            hasBg
                              ? "bg-emerald-600 text-white"
                              : "bg-slate-800 text-slate-300"
                          }`}
                        >
                          With Background
                        </button>
                        <button
                          type="button"
                          onClick={() => updateClip(sc.id, { bgColor: "" })}
                          className={`rounded-lg px-2.5 py-1 font-semibold ${
                            !hasBg
                              ? "bg-amber-600 text-white"
                              : "bg-slate-800 text-slate-300"
                          }`}
                        >
                          Without Background
                        </button>
                        {hasBg && (
                          <div className="flex items-center gap-1">
                            {["#000000", "#DC2626", "#1D4ED8", "#FACC15"].map(
                              (bg) => (
                                <button
                                  key={bg}
                                  type="button"
                                  onClick={() =>
                                    updateClip(sc.id, { bgColor: bg })
                                  }
                                  style={{ backgroundColor: bg }}
                                  className="h-5 w-5 rounded border border-slate-500"
                                  title={`BG ${bg}`}
                                />
                              )
                            )}
                            <input
                              type="color"
                              value={
                                sc.bgColor.startsWith("#")
                                  ? sc.bgColor
                                  : "#000000"
                              }
                              onChange={(e) =>
                                updateClip(sc.id, { bgColor: e.target.value })
                              }
                              className="h-6 w-7 cursor-pointer rounded border border-slate-700 bg-slate-950"
                              title="Custom background color"
                            />
                          </div>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>
            </>
          )}

        {overlayExtendClipId &&
          !showSpeedSheet &&
          !showTextStyleClipId &&
          project.clips.some((c) => c.id === overlayExtendClipId) && (
            <div className="absolute bottom-full left-0 right-0 z-40 flex flex-wrap items-center justify-center gap-2 border-t border-violet-500/40 bg-slate-900/95 px-3 py-1.5 text-xs font-semibold shadow-2xl">
              <span className="max-w-[100px] truncate text-[11px] text-violet-300">
                {project.clips.find((c) => c.id === overlayExtendClipId)?.name}
              </span>
              <button
                type="button"
                onClick={() => extendOverlayClip("left", overlayExtendClipId)}
                className="inline-flex items-center gap-1 rounded-full bg-violet-600 px-3 py-1 text-white hover:bg-violet-500 active:scale-95"
                title="Extend overlay to extreme left (0.0s)"
              >
                <ArrowLeftToLine className="h-4 w-4" />
                <span>Left</span>
              </button>
              <button
                type="button"
                onClick={() => extendOverlayClip("right", overlayExtendClipId)}
                className="inline-flex items-center gap-1 rounded-full bg-violet-600 px-3 py-1 text-white hover:bg-violet-500 active:scale-95"
                title="Extend overlay to extreme right (full main video end)"
              >
                <span>Right</span>
                <ArrowRightToLine className="h-4 w-4" />
              </button>
              {(() => {
                const target = project.clips.find(
                  (c) => c.id === overlayExtendClipId
                );
                if (
                  target &&
                  (target.kind === "text" ||
                    target.kind === "subtitle" ||
                    target.kind === "badge")
                ) {
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setShowTextStyleClipId(target.id);
                        setOverlayExtendClipId(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-3 py-1 text-white hover:bg-amber-500 active:scale-95"
                      title="Edit text color, font & background"
                    >
                      <Type className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                  );
                }
                return null;
              })()}
              <button
                type="button"
                onClick={() => setOverlayExtendClipId(null)}
                className="rounded-full bg-slate-800 p-1 text-slate-300 hover:bg-slate-700"
                title="Close extend buttons"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        {selectedClip &&
          !selectedClip.locked &&
          showSegmentDeleteBar &&
          !showSpeedSheet &&
          !overlayExtendClipId &&
          !typingClipId &&
          !showTextStyleClipId &&
          !showBgRemoveSheet && (
          <div className="absolute bottom-full left-0 right-0 z-30 flex items-center justify-center gap-1.5 border-t border-slate-700 bg-slate-900/95 px-2 py-1 text-[10px] font-semibold">
            {(() => {
              const c = selectedClip;
              const cEnd = c.startSec + c.durationSec;
              const inside =
                currentSec > c.startSec + 0.15 && currentSec < cEnd - 0.15;
              return (
                <>
                  <button
                    type="button"
                    disabled={!inside}
                    onClick={() => {
                      commitProject((prev) =>
                        cutRangeFromClip(prev, c.id, c.startSec, currentSec)
                      );
                      seekToSec(c.startSec);
                      setShowSegmentDeleteBar(false);
                      setStatusNote("Red line se pehle ka hissa delete hua");
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-rose-600/80 px-2.5 py-1 text-white disabled:opacity-35"
                    title="Delete only the part before the red line"
                  >
                    <Trash2 className="h-3 w-3" />
                    ◀ Red line se pehle
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      commitProject((prev) => deleteClip(prev, c.id, true));
                      setSelectedClipId(null);
                      setShowSegmentDeleteBar(false);
                      setStatusNote(`Deleted "${c.name}"`);
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-rose-700 px-2.5 py-1 text-white"
                    title="Delete this selected segment only"
                  >
                    <Trash2 className="h-3 w-3" />
                    Ye segment
                  </button>
                  <button
                    type="button"
                    disabled={!inside}
                    onClick={() => {
                      commitProject((prev) =>
                        cutRangeFromClip(prev, c.id, currentSec, cEnd)
                      );
                      seekToSec(currentSec);
                      setShowSegmentDeleteBar(false);
                      setStatusNote("Red line ke baad ka hissa delete hua");
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-rose-600/80 px-2.5 py-1 text-white disabled:opacity-35"
                    title="Delete only the part after the red line"
                  >
                    <Trash2 className="h-3 w-3" />
                    Red line ke baad ▶
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSegmentDeleteBar(false)}
                    className="rounded-full bg-slate-800 p-1 text-slate-300"
                    title="Close"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </>
              );
            })()}
          </div>
        )}
        <input
          ref={insertInputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime,image/*,video/*"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            const at = insertAtSecRef.current;
            insertAtSecRef.current = null;
            if (f) handleUploadMedia(f, at ?? undefined);
            e.target.value = "";
          }}
        />
        {showBgRemoveSheet && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setShowBgRemoveSheet(false)}
            />
            <div className="absolute bottom-full left-0 right-0 z-50 space-y-2.5 border-t border-emerald-500/40 bg-slate-900 p-3 text-xs shadow-2xl">
              {selectedClip &&
              (selectedClip.kind === "video" || selectedClip.kind === "image") ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-emerald-300">
                      Background Remover • {selectedClip.name} (
                      {selectedClip.trackId.startsWith("track-overlay")
                        ? "Overlay"
                        : "Main"}
                      )
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowBgRemoveSheet(false)}
                      className="rounded bg-slate-800 px-2.5 py-1 text-slate-200 hover:bg-slate-700"
                    >
                      Done
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={bgBusy}
                      onClick={() => {
                        if (selectedClip.kind === "image") {
                          handleRemoveBackground(selectedClip, "auto");
                        } else {
                          updateClip(selectedClip.id, {
                            chromaKey: "auto",
                            chromaStrength: selectedClip.chromaStrength ?? 0.5,
                          });
                          setStatusNote(
                            `Transparent BG applied to "${selectedClip.name}"`
                          );
                        }
                      }}
                      className={`rounded-lg px-3 py-1.5 font-semibold text-white disabled:opacity-50 ${
                        selectedClip.kind === "video" &&
                        selectedClip.chromaKey === "auto"
                          ? "bg-emerald-600 ring-1 ring-emerald-300"
                          : "bg-emerald-700 hover:bg-emerald-600"
                      }`}
                    >
                      {bgBusy ? "Removing..." : "Transparent BG (Auto)"}
                    </button>
                    <button
                      type="button"
                      disabled={bgBusy}
                      onClick={() => {
                        if (selectedClip.kind === "image") {
                          handleRemoveBackground(selectedClip, "green");
                        } else {
                          updateClip(selectedClip.id, {
                            chromaKey: "green",
                            chromaStrength: selectedClip.chromaStrength ?? 0.5,
                          });
                          setStatusNote(
                            `Green screen removed on "${selectedClip.name}"`
                          );
                        }
                      }}
                      className={`rounded-lg px-3 py-1.5 font-semibold text-white disabled:opacity-50 ${
                        selectedClip.kind === "video" &&
                        selectedClip.chromaKey === "green"
                          ? "bg-green-600 ring-1 ring-green-300"
                          : "bg-slate-800 hover:bg-slate-700"
                      }`}
                    >
                      Green Screen
                    </button>
                    <button
                      type="button"
                      disabled={bgBusy}
                      onClick={() => {
                        if (selectedClip.kind === "image") {
                          handleRemoveBackground(selectedClip, "blue");
                        } else {
                          updateClip(selectedClip.id, {
                            chromaKey: "blue",
                            chromaStrength: selectedClip.chromaStrength ?? 0.5,
                          });
                          setStatusNote(
                            `Blue screen removed on "${selectedClip.name}"`
                          );
                        }
                      }}
                      className={`rounded-lg px-3 py-1.5 font-semibold text-white disabled:opacity-50 ${
                        selectedClip.kind === "video" &&
                        selectedClip.chromaKey === "blue"
                          ? "bg-blue-600 ring-1 ring-blue-300"
                          : "bg-slate-800 hover:bg-slate-700"
                      }`}
                    >
                      Blue Screen
                    </button>
                    {(selectedClip.kind === "video" &&
                      selectedClip.chromaKey !== "none") ||
                    (selectedClip.kind === "image" &&
                      selectedClip.originalSourceUrl) ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedClip.kind === "video") {
                            updateClip(selectedClip.id, { chromaKey: "none" });
                            setStatusNote(
                              `Background restored on "${selectedClip.name}"`
                            );
                          } else if (selectedClip.originalSourceUrl) {
                            updateClip(selectedClip.id, {
                              sourceUrl: selectedClip.originalSourceUrl,
                              proxyUrl: selectedClip.originalSourceUrl,
                            });
                            setStatusNote(
                              `Original image restored on "${selectedClip.name}"`
                            );
                          }
                        }}
                        className="rounded-lg bg-rose-700/80 px-3 py-1.5 font-semibold text-white hover:bg-rose-600"
                      >
                        Restore Original
                      </button>
                    ) : null}
                  </div>

                  {selectedClip.kind === "video" ? (
                    <label className="block space-y-1">
                      <span className="text-[11px] text-slate-400">
                        Transparency Strength:{" "}
                        {Math.round((selectedClip.chromaStrength ?? 0.5) * 100)}%
                      </span>
                      <input
                        type="range"
                        min={0.1}
                        max={0.95}
                        step={0.05}
                        value={selectedClip.chromaStrength ?? 0.5}
                        onChange={(e) =>
                          updateClip(selectedClip.id, {
                            chromaStrength: Number(e.target.value),
                          })
                        }
                        className="w-full"
                      />
                    </label>
                  ) : (
                    <label className="block space-y-1">
                      <span className="text-[11px] text-slate-400">
                        Tolerance: {Math.round(bgTolerance * 100)}% (click mode above after adjusting)
                      </span>
                      <input
                        type="range"
                        min={0.05}
                        max={0.45}
                        step={0.02}
                        value={bgTolerance}
                        onChange={(e) => setBgTolerance(Number(e.target.value))}
                        className="w-full"
                      />
                    </label>
                  )}
                </>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-300">
                    Pehle timeline ya preview par us Overlay ya Main Video/Image ko select karein jiska background remove karna hai
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowBgRemoveSheet(false)}
                    className="shrink-0 rounded bg-slate-800 px-2.5 py-1 text-slate-200"
                  >
                    Close
                  </button>
                </div>
              )}
            </div>
          </>
        )}
        {showSpeedSheet && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setShowSpeedSheet(false)}
            />
            <div className="absolute bottom-full left-0 right-0 z-50 space-y-2 border-t border-slate-700 bg-slate-900 p-3 text-xs shadow-2xl">
              {selectedClip &&
              (selectedClip.kind === "video" || selectedClip.kind === "audio") ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-200">
                      Speed • {selectedClip.name} •{" "}
                      {(speedDraft ?? selectedClip.speed).toFixed(2)}x
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowSpeedSheet(false)}
                      className="rounded bg-slate-800 px-2 py-1 text-slate-300"
                    >
                      Close
                    </button>
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={4}
                    step={0.05}
                    value={speedDraft ?? selectedClip.speed}
                    onChange={(e) => setSpeedDraft(Number(e.target.value))}
                    onPointerUp={() => {
                      if (speedDraft !== null) applySpeed(selectedClip.id, speedDraft);
                    }}
                    onTouchEnd={() => {
                      if (speedDraft !== null) applySpeed(selectedClip.id, speedDraft);
                    }}
                    onKeyUp={() => {
                      if (speedDraft !== null) applySpeed(selectedClip.id, speedDraft);
                    }}
                    className="w-full"
                  />
                  <div className="flex gap-1.5 overflow-x-auto">
                    {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4].map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => applySpeed(selectedClip.id, v)}
                        className={`shrink-0 rounded-full px-3 py-1.5 font-semibold ${
                          Math.abs(selectedClip.speed - v) < 0.01
                            ? "bg-sky-600 text-white"
                            : "bg-slate-800 text-slate-200"
                        }`}
                      >
                        {v === 1 ? "Normal" : `${v}x`}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between">
                  <span className="text-slate-300">
                    Timeline par video ya music clip select karein, phir Speed badlein
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSpeedSheet(false)}
                    className="rounded bg-slate-800 px-2 py-1 text-slate-300"
                  >
                    Close
                  </button>
                </div>
              )}
            </div>
          </>
        )}
        {showTrackMenu && (
          <div className="fixed bottom-16 left-3 z-50 w-56 space-y-1 rounded-xl border border-slate-700 bg-slate-900 p-2 text-xs shadow-2xl">
            <label className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-slate-100 hover:bg-slate-800">
              <Music className="h-3.5 w-3.5 text-teal-400" />
              <span>Add Music (Audio)</span>
              <input
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac,.webm"
                disabled={uploading}
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  setShowTrackMenu(false);
                  if (f) handleUploadMedia(f);
                  e.target.value = "";
                }}
              />
            </label>
            <button
              type="button"
              onClick={() => {
                setShowTrackMenu(false);
                toggleMicRecord();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-slate-100 hover:bg-slate-800"
            >
              {micRecording ? (
                <Square className="h-3.5 w-3.5 text-rose-400" />
              ) : (
                <Mic className="h-3.5 w-3.5 text-rose-400" />
              )}
              <span>{micRecording ? "Stop Voiceover Mic" : "Record Voiceover (Mic)"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowTrackMenu(false);
                addQuickClip("blur");
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-slate-100 hover:bg-slate-800"
            >
              <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
              <span>Add Blur Box</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowTrackMenu(false);
                addQuickClip("subtitle");
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-slate-100 hover:bg-slate-800"
            >
              <Type className="h-3.5 w-3.5 text-sky-400" />
              <span>Add Subtitle</span>
            </button>
            <label className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-slate-100 hover:bg-slate-800">
              <FilePlus2 className="h-3.5 w-3.5 text-emerald-400" />
              <span>Import .SRT / .VTT Subtitles</span>
              <input
                type="file"
                accept=".srt,.vtt,text/plain"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  setShowTrackMenu(false);
                  if (f) handleImportSrt(f);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        )}

        <div className="flex items-center gap-1.5 overflow-x-auto px-2 py-1.5 text-[10px] font-medium">
          {/* 1. Import Video / Photo */}
          <label className="flex min-w-[56px] shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg bg-emerald-600/20 px-2 py-1.5 text-emerald-300 ring-1 ring-emerald-500/40 hover:bg-emerald-600/30">
            <Plus className="h-4 w-4" />
            <span>{uploading ? `${uploadProgress}%` : "Import"}</span>
            <input
              type="file"
              accept="video/mp4,video/webm,video/quicktime,image/*,video/*"
              disabled={uploading}
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUploadMedia(f);
                e.target.value = "";
              }}
            />
          </label>

          {/* 2. Overlay PiP */}
          <button
            type="button"
            onClick={() => {
              setOverlayTab("image");
              setShowOverlayModal(true);
            }}
            className="flex min-w-[56px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-indigo-600/20 px-2 py-1.5 text-indigo-300 ring-1 ring-indigo-500/40 hover:bg-indigo-600/30"
          >
            <ImageIcon className="h-4 w-4" />
            <span>Overlay</span>
          </button>

          {/* 3. CapCut-style 1-Tap Split */}
          <button
            type="button"
            onClick={handleSplitAtPlayhead}
            className="flex min-w-[52px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-amber-500/20 px-2 py-1.5 text-amber-300 ring-1 ring-amber-500/40 hover:bg-amber-500/30"
            title="Split clip at red playhead"
          >
            <Scissors className="h-4 w-4" />
            <span>Split</span>
          </button>

          {/* 4b. Speed */}
          <button
            type="button"
            onClick={() => setShowSpeedSheet((v) => !v)}
            className={`flex min-w-[52px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1.5 ${
              showSpeedSheet
                ? "bg-sky-600/40 text-sky-100 ring-1 ring-sky-400"
                : "bg-slate-800 text-sky-300 hover:bg-slate-700"
            }`}
            title="Video / music speed"
          >
            <Gauge className="h-4 w-4" />
            <span>Speed</span>
          </button>

          {/* 4c. Extract Audio from selected video */}
          <button
            type="button"
            onClick={() => extractAudioFromClip(selectedClip ?? null)}
            className="flex min-w-[56px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-teal-700/30 px-2 py-1.5 text-teal-200 ring-1 ring-teal-600/40 hover:bg-teal-700/40"
            title="Extract music/audio from selected video"
          >
            <AudioLines className="h-4 w-4" />
            <span>Extract</span>
          </button>

          {/* 5. Clear All (Near Front) */}
          <button
            type="button"
            onClick={() => {
              commitProject((prev) =>
                recomputeProjectDuration({
                  ...prev,
                  meta: {
                    ...prev.meta,
                    tickerText: "",
                    location: "",
                  },
                  tracks: prev.tracks.map((t) => ({ ...t, collapsed: false })),
                  clips: [],
                })
              );
              setSelectedClipId(null);
              seekToSec(0);
              setStatusNote("Timeline cleared — tap Import to add video or photo");
            }}
            className="flex min-w-[56px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-rose-900/50 px-2 py-1.5 text-rose-200 hover:bg-rose-800/70"
            title="Clear all clips from timeline"
          >
            <Trash2 className="h-4 w-4" />
            <span>Clear All</span>
          </button>

          {/* 7. Crop & Reset Crop */}
          <button
            type="button"
            onClick={() => {
              if (cropMode) {
                setCropMode(false);
                return;
              }
              const target =
                (selectedClip &&
                (selectedClip.kind === "video" || selectedClip.kind === "image")
                  ? selectedClip
                  : activeOverlayClips.find(
                      (c) => c.kind === "video" || c.kind === "image"
                    )) ?? null;
              if (!target) {
                setStatusNote("Crop karne ke liye pehle video ya image clip select karein");
                return;
              }
              setSelectedClipId(target.id);
              setOverlayEditMode(true);
              if (isPlaying) playerRef.current?.pause();
              setCropMode(true);
              setStatusNote("Ungliyon (fingers) se orange Crop box ke handles drag karke crop karein");
            }}
            className={`flex min-w-[52px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1.5 ${
              cropMode
                ? "bg-amber-600 text-white ring-1 ring-amber-300"
                : "bg-slate-800 text-amber-300 hover:bg-slate-700"
            }`}
          >
            <Crop className="h-4 w-4" />
            <span>{cropMode ? "Done" : "Crop"}</span>
          </button>
          {selectedClip &&
            ((selectedClip.cropTop ?? 0) > 0 ||
              (selectedClip.cropRight ?? 0) > 0 ||
              (selectedClip.cropBottom ?? 0) > 0 ||
              (selectedClip.cropLeft ?? 0) > 0) && (
              <button
                type="button"
                onClick={() =>
                  updateClip(selectedClip.id, {
                    cropTop: 0,
                    cropRight: 0,
                    cropBottom: 0,
                    cropLeft: 0,
                  })
                }
                className="flex min-w-[52px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-slate-800 px-2 py-1.5 text-slate-300 hover:bg-slate-700"
              >
                <X className="h-4 w-4" />
                <span>No Crop</span>
              </button>
            )}

          {/* 7b. Remove BG (Transparent Background for selected Overlay or Main Video/Image) */}
          <button
            type="button"
            onClick={() => {
              setShowSpeedSheet(false);
              setShowTextStyleClipId(null);
              setTypingClipId(null);
              setShowBgRemoveSheet((v) => !v);
            }}
            className={`flex min-w-[60px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1.5 ${
              showBgRemoveSheet
                ? "bg-emerald-600 text-white ring-1 ring-emerald-300"
                : "bg-emerald-900/40 text-emerald-300 hover:bg-emerald-800/50"
            }`}
            title="Remove background (make transparent) for selected overlay or main video/image"
          >
            <Eraser className="h-4 w-4" />
            <span>Remove BG</span>
          </button>

          {/* 8. Edit Clip (Properties) */}
          {selectedClip && (
            <button
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              className="flex min-w-[56px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-blue-600/30 px-2 py-1.5 text-blue-300 ring-1 ring-blue-500 lg:hidden"
            >
              <Layers className="h-4 w-4" />
              <span>Edit Clip</span>
            </button>
          )}

          {/* 9. Text / Subtitle / Audio-Sub-Blur / Badge / Shape */}
          <button
            type="button"
            onClick={() => addQuickClip("text")}
            className="flex min-w-[50px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-slate-800 px-2 py-1.5 text-sky-300 hover:bg-slate-700"
          >
            <Type className="h-4 w-4" />
            <span>Text</span>
          </button>
          <button
            type="button"
            onClick={() => addQuickClip("subtitle")}
            className="flex min-w-[56px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-slate-800 px-2 py-1.5 text-amber-300 hover:bg-slate-700"
          >
            <Languages className="h-4 w-4" />
            <span>Subtitle</span>
          </button>
          <button
            type="button"
            onClick={() => setShowTrackMenu((v) => !v)}
            className={`flex min-w-[58px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1.5 ${
              micRecording
                ? "animate-pulse bg-rose-600 text-white"
                : "bg-teal-700/30 text-teal-300 ring-1 ring-teal-600/40 hover:bg-teal-700/40"
            }`}
          >
            <Music className="h-4 w-4" />
            <span>{micRecording ? "Mic..." : "Audio/Sub"}</span>
          </button>
          {micRecording && (
            <button
              type="button"
              onClick={toggleMicRecord}
              className="flex min-w-[56px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-rose-600 px-2 py-1.5 text-white hover:bg-rose-500"
            >
              <Square className="h-4 w-4" />
              <span>Stop Mic</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => addQuickClip("badge")}
            className="flex min-w-[50px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-slate-800 px-2 py-1.5 text-slate-200 hover:bg-slate-700"
          >
            <Sparkles className="h-4 w-4 text-amber-400" />
            <span>Badge</span>
          </button>
          <button
            type="button"
            onClick={() => addShapeClip("rect")}
            className="flex min-w-[50px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-slate-800 px-2 py-1.5 text-rose-300 hover:bg-slate-700"
          >
            <Square className="h-4 w-4" />
            <span>Shape</span>
          </button>

          {/* 10. Speakers (Main / Overlay / Music) */}
          {(() => {
            const mainTrack = project.tracks.find((t) => t.id === "track-video");
            const isMainMuted = !!mainTrack?.muted;
            const overlayTracks = project.tracks.filter((t) =>
              t.id.startsWith("track-overlay")
            );
            const hasOverlayVideo = project.clips.some(
              (c) =>
                c.trackId.startsWith("track-overlay") && c.kind === "video"
            );
            const isOverlayMuted =
              overlayTracks.length > 0 && overlayTracks.every((t) => !!t.muted);
            const musicTrack = project.tracks.find((t) => t.id === "track-music");
            const isMusicMuted = !!musicTrack?.muted;

            return (
              <>
                <button
                  type="button"
                  onClick={() =>
                    commitProject((prev) => ({
                      ...prev,
                      tracks: prev.tracks.map((t) =>
                        t.id === "track-video" ? { ...t, muted: !t.muted } : t
                      ),
                    }))
                  }
                  className={`flex min-w-[56px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1.5 ${
                    isMainMuted
                      ? "bg-rose-900/50 text-rose-200"
                      : "bg-emerald-900/40 text-emerald-200"
                  }`}
                >
                  {isMainMuted ? (
                    <VolumeX className="h-4 w-4" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                  <span>Main:{isMainMuted ? "OFF" : "ON"}</span>
                </button>
                {(hasOverlayVideo || overlayTracks.length > 0) && (
                  <button
                    type="button"
                    onClick={() =>
                      commitProject((prev) => ({
                        ...prev,
                        tracks: prev.tracks.map((t) =>
                          t.id.startsWith("track-overlay")
                            ? { ...t, muted: !isOverlayMuted }
                            : t
                        ),
                      }))
                    }
                    className={`flex min-w-[56px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1.5 ${
                      isOverlayMuted
                        ? "bg-rose-900/50 text-rose-200"
                        : "bg-indigo-900/40 text-indigo-200"
                    }`}
                  >
                    {isOverlayMuted ? (
                      <VolumeX className="h-4 w-4" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                    <span>Ov:{isOverlayMuted ? "OFF" : "ON"}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    commitProject((prev) => ({
                      ...prev,
                      tracks: prev.tracks.map((t) =>
                        t.id === "track-music" ? { ...t, muted: !t.muted } : t
                      ),
                    }))
                  }
                  className={`flex min-w-[56px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1.5 ${
                    isMusicMuted
                      ? "bg-rose-900/50 text-rose-200"
                      : "bg-teal-900/40 text-teal-200"
                  }`}
                >
                  {isMusicMuted ? (
                    <VolumeX className="h-4 w-4" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                  <span>Music:{isMusicMuted ? "OFF" : "ON"}</span>
                </button>
              </>
            );
          })()}

          {/* 11. Handles / Snap / Zoom */}
          <button
            type="button"
            onClick={() => setOverlayEditMode((v) => !v)}
            className={`flex min-w-[56px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1.5 ${
              overlayEditMode
                ? "bg-sky-900/50 text-sky-300"
                : "bg-slate-800 text-slate-400"
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Handles</span>
          </button>
          <button
            type="button"
            onClick={() => setSnapEnabled((s) => !s)}
            className={`flex min-w-[50px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1.5 ${
              snapEnabled
                ? "bg-sky-900/50 text-sky-300"
                : "bg-slate-800 text-slate-400"
            }`}
          >
            <Layers className="h-4 w-4" />
            <span>Snap:{snapEnabled ? "ON" : "OFF"}</span>
          </button>
          <button
            type="button"
            onClick={() => setPxPerSec((z) => Math.max(16, z - 8))}
            className="flex min-w-[46px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-slate-800 px-2 py-1.5 text-slate-200 hover:bg-slate-700"
          >
            <ZoomOut className="h-4 w-4" />
            <span>Zoom-</span>
          </button>
          <button
            type="button"
            onClick={() => setPxPerSec((z) => Math.min(100, z + 8))}
            className="flex min-w-[46px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-slate-800 px-2 py-1.5 text-slate-200 hover:bg-slate-700"
          >
            <ZoomIn className="h-4 w-4" />
            <span>Zoom+</span>
          </button>

          {/* 12. AI Studio / New / Recent / Thumb / Shortcuts / Scene / Clear */}
          <button
            type="button"
            onClick={() => setShowAiStudio(true)}
            className="flex min-w-[56px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-violet-600/30 px-2 py-1.5 text-violet-200 ring-1 ring-violet-500/40"
          >
            <Sparkles className="h-4 w-4" />
            <span>AI Studio</span>
          </button>
          <button
            type="button"
            onClick={() => setShowNewVideo(true)}
            className="flex min-w-[50px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-slate-800 px-2 py-1.5 text-emerald-300 hover:bg-slate-700"
          >
            <FilePlus2 className="h-4 w-4" />
            <span>New</span>
          </button>
          <button
            type="button"
            onClick={() => setShowRecent(true)}
            className="flex min-w-[52px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-slate-800 px-2 py-1.5 text-amber-300 hover:bg-slate-700"
          >
            <FolderOpen className="h-4 w-4" />
            <span>Your Work</span>
          </button>
          <button
            type="button"
            onClick={handleThumbFromFrame}
            className="flex min-w-[52px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-slate-800 px-2 py-1.5 text-emerald-300 hover:bg-slate-700"
          >
            <ImageIcon className="h-4 w-4" />
            <span>Thumb</span>
          </button>
          <button
            type="button"
            onClick={() => setShowShortcutsModal(true)}
            className="flex min-w-[56px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-slate-800 px-2 py-1.5 text-amber-300 hover:bg-slate-700"
          >
            <Keyboard className="h-4 w-4" />
            <span>Keys</span>
          </button>
          <Link
            href={`/editor/${legacyProjectId}`}
            className="flex min-w-[50px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-slate-800 px-2 py-1.5 text-slate-300 hover:bg-slate-700"
          >
            <Film className="h-4 w-4" />
            <span>Scene</span>
          </Link>
        </div>
      </div>

      <div className="hidden border-t border-slate-800 bg-slate-900 px-3 py-1 text-[10px] text-slate-500 lg:block">
        Mouse: click = select &amp; open settings • double-click = edit text •
        right-click = menu • drag clip = move • drag clip edges = trim • drag
        ruler = scrub • Ctrl+wheel = zoom. Keys: Space play • S split • Del
        delete • Ctrl+D duplicate • Ctrl+Z / Ctrl+Y undo / redo • ← / → frame
        (Shift = 1s) • T text • C subtitle • B badge • Ctrl+B/I/U style •
        Ctrl+[/] size • Home / End
      </div>

      {/* Mobile Bottom Sheet Inspector */}
      {mobileSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end bg-black/60 lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileSheetOpen(false);
          }}
        >
          <div className="max-h-[75vh] overflow-y-auto rounded-t-2xl border-t border-slate-700 bg-slate-900 p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold">Clip Properties</span>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                className="rounded bg-slate-800 px-3 py-1 text-xs"
              >
                Done
              </button>
            </div>
            <ClipInspector
              clip={selectedClip}
              currentSec={currentSec}
              textFocusTick={textFocusTick}
              bgTolerance={bgTolerance}
              onBgToleranceChange={setBgTolerance}
              onRemoveBackground={(mode) => handleRemoveBackground(selectedClip, mode)}
              bgBusy={bgBusy}
              projectPanel={projectPanel}
              onUpdate={(patch) =>
                selectedClip && updateClip(selectedClip.id, patch)
              }
              onSplit={() =>
                selectedClip &&
                commitProject((prev) =>
                  splitClipAtTime(prev, selectedClip.id, currentSec)
                )
              }
              onDuplicate={() =>
                selectedClip &&
                commitProject((prev) => duplicateClip(prev, selectedClip.id))
              }
              onDelete={(ripple) => {
                if (!selectedClip) return;
                commitProject((prev) =>
                  deleteClip(prev, selectedClip.id, ripple)
                );
                setSelectedClipId(null);
                setMobileSheetOpen(false);
              }}
            />
          </div>
        </div>
      )}
      {ctxMenu && (
        <div
          className="fixed z-[70] min-w-[170px] overflow-hidden rounded-lg border border-slate-700 bg-slate-900 py-1 text-xs shadow-2xl"
          style={{
            left: Math.min(ctxMenu.x, (typeof window !== "undefined" ? window.innerWidth : 1200) - 190),
            top: Math.min(ctxMenu.y, (typeof window !== "undefined" ? window.innerHeight : 800) - 190),
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {CTX_ITEMS.map((item) => (
            <button
              key={item.action}
              type="button"
              onClick={() => runCtxAction(item.action)}
              className="block w-full px-3 py-1.5 text-left hover:bg-slate-800"
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      <RecentVideosModal
        open={showRecent}
        currentId={videoProjectId}
        onClose={() => setShowRecent(false)}
        onOpen={(row: RecentVideoRow) => {
          setShowRecent(false);
          void switchToRecord(row);
        }}
        onRenameCurrent={(newTitle: string) => {
          patchMeta({ title: newTitle });
        }}
      />
      <ExportQualityModal
        open={showExportQuality}
        ratio={project.meta.ratio}
        rendering={rendering}
        selectedQuality={exportQuality}
        onSelectQuality={setExportQuality}
        onClose={() => setShowExportQuality(false)}
        onConfirm={(q) => void handleRenderMp4(q)}
      />
      <NewVideoModal
        open={showNewVideo}
        creating={creatingVideo}
        defaultRatio={project.meta.ratio}
        onClose={() => setShowNewVideo(false)}
        onCreate={createNewVideo}
      />

      {/* Overlay Gallery Picker Modal */}
      {showOverlayModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowOverlayModal(false);
          }}
        >
          <div className="w-full max-w-lg space-y-3 rounded-xl border border-slate-700 bg-slate-900 p-4 text-xs text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">
                Add Overlay (Image / Video PiP)
              </h2>
              <button
                type="button"
                onClick={() => setShowOverlayModal(false)}
                className="rounded bg-slate-800 px-2 py-1 hover:bg-slate-700"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setOverlayTab("image")}
                className={`rounded py-2 font-semibold ${
                  overlayTab === "image"
                    ? "bg-blue-600 text-white"
                    : "bg-slate-800 text-slate-300"
                }`}
              >
                Image Overlay
              </button>
              <button
                type="button"
                onClick={() => setOverlayTab("video")}
                className={`rounded py-2 font-semibold ${
                  overlayTab === "video"
                    ? "bg-blue-600 text-white"
                    : "bg-slate-800 text-slate-300"
                }`}
              >
                Video Overlay (PiP)
              </button>
            </div>

            <label className="relative flex w-full cursor-pointer items-center justify-center gap-2 rounded bg-emerald-600 py-2.5 font-semibold text-white hover:bg-emerald-500">
              <Plus className="h-4 w-4" />
              <span>
                {uploading
                  ? `Uploading ${uploadProgress}%...`
                  : overlayTab === "image"
                  ? "Select Image from Device Gallery"
                  : "Select Video from Device Gallery"}
              </span>
              <input
                type="file"
                accept={overlayTab === "image" ? "image/*" : "video/*"}
                disabled={uploading}
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleOverlayFileUpload(f);
                  e.target.value = "";
                }}
              />
            </label>

            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              From Media Gallery ({overlayTab === "image" ? "Images" : "Videos"})
            </p>
            <div className="grid max-h-60 grid-cols-3 gap-2 overflow-y-auto">
              {galleryItems
                .filter((g) => g.kind === overlayTab)
                .map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      addOverlayClip(overlayTab, item.mediaUrl, item.title)
                    }
                    className="group overflow-hidden rounded border border-slate-700 bg-slate-800 text-left hover:border-blue-500"
                  >
                    {overlayTab === "image" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.mediaUrl}
                        alt={item.title}
                        className="h-20 w-full object-cover"
                      />
                    ) : (
                      <div
                        className="relative h-24 w-full bg-black"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <video
                          src={item.mediaUrl}
                          controls
                          preload="metadata"
                          playsInline
                          className="h-full w-full object-cover"
                        />
                      </div>
                    )}
                    <div className="truncate p-1 text-[10px] text-slate-300">
                      {item.title}
                    </div>
                  </button>
                ))}
              {galleryItems.filter((g) => g.kind === overlayTab).length === 0 && (
                <p className="col-span-3 py-6 text-center text-slate-400">
                  No gallery {overlayTab}s found. Select from device gallery above.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
      <AiPromptStudioModal
        open={showAiStudio}
        title="AI Video News Studio"
        subtitle="Prompt likhein, news/link paste karein, ya Mic se bolkar script/headline/subtitles banayein"
        onClose={() => setShowAiStudio(false)}
        actions={[
          { id: "headline-ticker", label: "Add Headline + Ticker", variant: "primary" },
          { id: "text-overlay", label: "Add Script as Text", variant: "emerald" },
          { id: "subtitles", label: "Add as Subtitles", variant: "secondary" },
        ]}
        onApply={(actionId, res: AiStudioResult) => {
          const cur = projectRef.current;
          if (!cur) return;
          const dims = getVideoDimensions(cur.meta.ratio);
          if (actionId === "headline-ticker") {
            const id = `text-${Date.now().toString(36)}`;
            const newClip = makeClip({
              id,
              trackId: "track-text",
              kind: "text",
              name: "AI Headline",
              startSec: Number((Math.floor(currentSec * 30) / 30).toFixed(3)),
              durationSec: 6,
              text: res.headline || res.subhead,
              fontSize: 40,
              fill: "#FFFFFF",
              bgColor: "",
              align: "center",
              transform: {
                x: 64,
                y: Math.round(dims.height * 0.14),
                width: dims.width - 128,
                height: 120,
                scale: 1,
                rotation: 0,
                opacity: 1,
              },
            });
            commitProject((prev) =>
              recomputeProjectDuration({
                ...prev,
                meta: {
                  ...prev.meta,
                  tickerText: res.ticker || prev.meta.tickerText,
                },
                clips: [...prev.clips, newClip],
              })
            );
            setSelectedClipId(id);
            setStatusNote("AI Headline & Ticker added to timeline");
          } else if (actionId === "text-overlay") {
            const id = `text-${Date.now().toString(36)}`;
            const newClip = makeClip({
              id,
              trackId: "track-text",
              kind: "text",
              name: "AI Script Text",
              startSec: Number((Math.floor(currentSec * 30) / 30).toFixed(3)),
              durationSec: 8,
              text: res.script || res.subhead || res.headline,
              fontSize: 34,
              fill: "#FFFFFF",
              bgColor: "",
              align: "left",
              transform: {
                x: 64,
                y: Math.round(dims.height * 0.45),
                width: dims.width - 128,
                height: 180,
                scale: 1,
                rotation: 0,
                opacity: 1,
              },
            });
            commitProject((prev) =>
              recomputeProjectDuration({
                ...prev,
                clips: [...prev.clips, newClip],
              })
            );
            setSelectedClipId(id);
            setStatusNote("AI Script added as plain text overlay");
          } else if (actionId === "subtitles") {
            const rawLines = (res.script || res.subhead || res.headline)
              .split(/(?<=[।.!?])\s+/)
              .map((s) => s.trim())
              .filter(Boolean);
            const lines = rawLines.length > 0 ? rawLines : [res.headline];
            let cursor = Number((Math.floor(currentSec * 30) / 30).toFixed(3));
            const subClips = lines.map((line, i) => {
              const dur = Math.max(2.5, Math.min(6, Number((line.length * 0.08).toFixed(1))));
              const c = makeClip({
                id: `sub-ai-${Date.now().toString(36)}-${i}`,
                trackId: "track-subtitles",
                kind: "subtitle",
                name: `AI Sub ${i + 1}`,
                startSec: cursor,
                durationSec: dur,
                text: line,
                fontSize: 32,
                fill: "#FFFFFF",
                bgColor: "rgba(9,13,22,0.85)",
                align: "center",
              });
              cursor = Number((cursor + dur).toFixed(2));
              return c;
            });
            commitProject((prev) =>
              recomputeProjectDuration({
                ...prev,
                meta: { ...prev.meta, burnInSubtitles: true },
                tracks: prev.tracks.map((t) =>
                  t.id === "track-subtitles" ? { ...t, collapsed: false, hidden: false } : t
                ),
                clips: [...prev.clips, ...subClips],
              })
            );
            setStatusNote(`Added ${subClips.length} AI subtitle clip(s)`);
          }
          setShowAiStudio(false);
        }}
      />

      {/* Split & Micro-Trim Options Modal */}
      {showSplitModal && selectedClip && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowSplitModal(false);
          }}
        >
          <div className="w-full max-w-md space-y-3 rounded-xl border border-slate-700 bg-slate-900 p-4 text-xs text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div>
                <h2 className="flex items-center gap-1.5 text-sm font-bold text-white">
                  <Scissors className="h-4 w-4 text-amber-400" />
                  Split &amp; Micro-Trim Options
                </h2>
                <p className="text-[11px] text-slate-400">
                  Clip: {selectedClip.name} ({selectedClip.startSec.toFixed(2)}s –{" "}
                  {(selectedClip.startSec + selectedClip.durationSec).toFixed(2)}s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSplitModal(false)}
                className="rounded-lg bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Split at exact time */}
            <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/70 p-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-amber-300">
                  Split Clip Into 2 Parts
                </span>
                <button
                  type="button"
                  onClick={() => setSplitTimeInput(Number(currentSec.toFixed(2)))}
                  className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-sky-300 hover:bg-slate-700"
                >
                  Use Playhead ({currentSec.toFixed(2)}s)
                </button>
              </div>
              {selectedClip.durationSec <= 0.6 ? (
                <p className="text-[11px] text-rose-300">
                  Clip duration must be greater than 0.6s to split.
                </p>
              ) : (
                <>
                  <input
                    type="range"
                    min={Number((selectedClip.startSec + 0.3).toFixed(2))}
                    max={Number(
                      (
                        selectedClip.startSec +
                        selectedClip.durationSec -
                        0.3
                      ).toFixed(2)
                    )}
                    step={0.05}
                    value={Math.min(
                      selectedClip.startSec + selectedClip.durationSec - 0.3,
                      Math.max(selectedClip.startSec + 0.3, splitTimeInput)
                    )}
                    onChange={(e) => setSplitTimeInput(Number(e.target.value))}
                    className="w-full"
                  />
                  <div className="flex items-center gap-2">
                    <label className="flex-1 space-y-1">
                      <span className="text-[10px] text-slate-400">
                        Split At Time (s)
                      </span>
                      <TimingNumberInput
                        value={splitTimeInput}
                        min={Number((selectedClip.startSec + 0.3).toFixed(2))}
                        step={0.1}
                        onCommit={(v) => setSplitTimeInput(v)}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const splitAt = Math.min(
                          selectedClip.startSec + selectedClip.durationSec - 0.3,
                          Math.max(selectedClip.startSec + 0.3, splitTimeInput)
                        );
                        commitProject((prev) =>
                          splitClipAtTime(prev, selectedClip.id, splitAt)
                        );
                        setStatusNote(
                          `Split "${selectedClip.name}" at ${splitAt.toFixed(2)}s`
                        );
                        setShowSplitModal(false);
                      }}
                      className="mt-4 inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-2 font-semibold text-white hover:bg-amber-500"
                    >
                      <Scissors className="h-3.5 w-3.5" />
                      Split Clip Now
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Micro-Trim Start / End / Duration */}
            <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/70 p-3">
              <span className="block font-semibold text-sky-300">
                Micro-Trim Start / Close / Duration
              </span>
              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-400">Start (s)</span>
                  <TimingNumberInput
                    value={selectedClip.startSec}
                    min={0}
                    step={0.1}
                    onCommit={(v) =>
                      updateClip(selectedClip.id, { startSec: Math.max(0, v) })
                    }
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-400">
                    End / Close (s)
                  </span>
                  <TimingNumberInput
                    value={selectedClip.startSec + selectedClip.durationSec}
                    min={selectedClip.startSec + 0.2}
                    step={0.1}
                    onCommit={(nextEnd) =>
                      updateClip(selectedClip.id, {
                        durationSec: Math.max(
                          0.2,
                          Number((nextEnd - selectedClip.startSec).toFixed(2))
                        ),
                      })
                    }
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-400">Duration (s)</span>
                  <TimingNumberInput
                    value={selectedClip.durationSec}
                    min={0.2}
                    step={0.1}
                    onCommit={(v) =>
                      updateClip(selectedClip.id, {
                        durationSec: Math.max(0.2, v),
                      })
                    }
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-400">
                    Trim In (Source s)
                  </span>
                  <TimingNumberInput
                    value={selectedClip.trimInSec}
                    min={0}
                    step={0.1}
                    onCommit={(v) =>
                      updateClip(selectedClip.id, { trimInSec: Math.max(0, v) })
                    }
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-400">
                    Trim Out (Source s)
                  </span>
                  <TimingNumberInput
                    value={selectedClip.trimOutSec}
                    min={0}
                    step={0.1}
                    onCommit={(v) =>
                      updateClip(selectedClip.id, { trimOutSec: Math.max(0, v) })
                    }
                  />
                </label>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowSplitModal(false)}
                className="rounded-lg bg-slate-800 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-700"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
      <ShortcutsModal
        open={showShortcutsModal}
        title="Video Editor Shortcuts Setup"
        shortcuts={shortcuts}
        defaults={DEFAULT_VIDEO_SHORTCUTS}
        onChange={(next) => {
          setShortcuts(next);
          saveShortcuts("myportal:videoShortcuts", next);
        }}
        onClose={() => setShowShortcutsModal(false)}
      />
    </div>
  );
}

function TimingNumberInput({
  value,
  min = 0,
  step = 0.1,
  onCommit,
}: {
  value: number;
  min?: number;
  step?: number;
  onCommit: (next: number) => void;
}) {
  const [draft, setDraft] = useState(String(Number(value.toFixed(2))));
  const [focused, setFocused] = useState(false);

  const displayVal = focused ? draft : String(Number(value.toFixed(2)));

  return (
    <input
      type="number"
      min={min}
      step={step}
      value={displayVal}
      onFocus={() => {
        setDraft(String(Number(value.toFixed(2))));
        setFocused(true);
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        const n = Number(raw);
        if (raw.trim() !== "" && Number.isFinite(n) && n >= min) {
          onCommit(Number(n.toFixed(2)));
        }
      }}
      onBlur={() => {
        setFocused(false);
        const n = Number(draft);
        if (Number.isFinite(n) && n >= min) {
          onCommit(Number(n.toFixed(2)));
        }
      }}
      className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white"
    />
  );
}

function ClipInspector({
  clip,
  currentSec,
  onUpdate,
  onSplit,
  onDuplicate,
  onDelete,
  textFocusTick,
  bgTolerance,
  onBgToleranceChange,
  onRemoveBackground,
  bgBusy,
  projectPanel,
}: {
  clip: TimelineClip | null;
  currentSec: number;
  onUpdate: (patch: Partial<TimelineClip>) => void;
  onSplit: () => void;
  onDuplicate: () => void;
  onDelete: (ripple: boolean) => void;
  textFocusTick?: number;
  bgTolerance: number;
  onBgToleranceChange: (v: number) => void;
  onRemoveBackground: (mode?: BgRemoveMode) => void;
  bgBusy: boolean;
  projectPanel: React.ReactNode;
}) {
  const textAreaRef = useRef<HTMLTextAreaElement | null>(null);
  const [tab, setTab] = useState<"basic" | "pos" | "fx" | "audio">("basic");
  const [translating, setTranslating] = useState<"en" | "hi" | null>(null);
  const [shapeImgUploading, setShapeImgUploading] = useState(false);
  const [shapeImgErr, setShapeImgErr] = useState<string | null>(null);

  const handleTranslateClipText = async (targetLang: "en" | "hi") => {
    if (!clip || !clip.text.trim()) return;
    setTranslating(targetLang);
    try {
      const res = await fetch("/api/ai/alter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "translate",
          text: clip.text,
          language: targetLang,
          tone: "serious",
        }),
      });
      const data = (await res.json()) as {
        alteredText?: string;
        headline?: string;
        result?: { alteredText?: string; headline?: string };
      };
      const payload = data.result ?? data;
      const out = payload.alteredText || payload.headline;
      if (res.ok && out) {
        onUpdate({ text: out });
      }
    } finally {
      setTranslating(null);
    }
  };

  useEffect(() => {
    if (textFocusTick && textAreaRef.current) {
      textAreaRef.current.focus();
      textAreaRef.current.select();
    }
  }, [textFocusTick]);
  if (!clip) {
    return <>{projectPanel}</>;
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden text-xs">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800 px-3 py-2">
        <span className="truncate font-semibold text-white">{clip.name}</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onSplit}
            className="rounded bg-slate-800 p-1.5 hover:bg-slate-700"
            title="Split at Playhead"
          >
            <Scissors className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            className="rounded bg-slate-800 p-1.5 hover:bg-slate-700"
            title="Duplicate"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(false)}
            className="rounded bg-rose-900/60 p-1.5 text-rose-300 hover:bg-rose-800"
            title="Delete"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(true)}
            className="rounded bg-rose-950 px-2 py-1 text-[10px] text-rose-300 ring-1 ring-rose-800"
            title="Ripple Delete"
          >
            Ripple
          </button>
        </div>
      </div>

      {/* Horizontal Inspector Tabs */}
      <div className="flex shrink-0 gap-1 border-b border-slate-800 bg-slate-950/60 px-2 py-1.5">
        {(
          [
            ["basic", "Basic"],
            ["pos", "Pos & Time"],
            ["fx", "FX & Color"],
            ["audio", "Audio & Speed"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex-1 rounded px-2 py-1 text-[11px] font-medium transition-colors ${
              tab === id
                ? "bg-sky-600 text-white"
                : "bg-slate-800/80 text-slate-300 hover:bg-slate-700"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
      {tab === "pos" && (
      <div className="space-y-2 rounded border border-slate-800 bg-slate-950/60 p-2">
        <div className="grid grid-cols-3 gap-2">
          <label className="block space-y-1">
            <span className="text-[11px] text-slate-400">Start Time (s)</span>
            <TimingNumberInput
              value={clip.startSec}
              min={0}
              step={0.1}
              onCommit={(v) => onUpdate({ startSec: Math.max(0, v) })}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] text-slate-400">End / Close (s)</span>
            <TimingNumberInput
              value={clip.startSec + clip.durationSec}
              min={clip.startSec + 0.2}
              step={0.1}
              onCommit={(nextEnd) =>
                onUpdate({
                  durationSec: Math.max(0.2, Number((nextEnd - clip.startSec).toFixed(2))),
                })
              }
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] text-slate-400">Duration (s)</span>
            <TimingNumberInput
              value={clip.durationSec}
              min={0.2}
              step={0.1}
              onCommit={(v) => onUpdate({ durationSec: Math.max(0.2, v) })}
            />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            <span className="text-[11px] text-slate-400">Trim In (Source s)</span>
            <TimingNumberInput
              value={clip.trimInSec}
              min={0}
              step={0.1}
              onCommit={(v) => onUpdate({ trimInSec: Math.max(0, v) })}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] text-slate-400">Trim Out (Source s)</span>
            <TimingNumberInput
              value={clip.trimOutSec}
              min={0}
              step={0.1}
              onCommit={(v) => onUpdate({ trimOutSec: Math.max(0, v) })}
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => {
              const end = clip.startSec + clip.durationSec;
              const nextStart = Math.max(0, Math.min(end - 0.2, Number(currentSec.toFixed(2))));
              const delta = nextStart - clip.startSec;
              onUpdate({
                startSec: nextStart,
                durationSec: Math.max(0.2, Number((end - nextStart).toFixed(2))),
                trimInSec: Math.max(0, Number((clip.trimInSec + delta).toFixed(2))),
              });
            }}
            className="rounded bg-slate-800 px-2 py-1 text-[10px] text-sky-300 hover:bg-slate-700"
          >
            Set Start @ {currentSec.toFixed(1)}s
          </button>
          <button
            type="button"
            onClick={() => {
              const nextDur = Math.max(0.2, Number((currentSec - clip.startSec).toFixed(2)));
              onUpdate({ durationSec: nextDur });
            }}
            className="rounded bg-slate-800 px-2 py-1 text-[10px] text-amber-300 hover:bg-slate-700"
          >
            Set End @ {currentSec.toFixed(1)}s
          </button>
          <button
            type="button"
            onClick={onSplit}
            className="rounded bg-slate-800 px-2 py-1 text-[10px] text-emerald-300 hover:bg-slate-700"
          >
            Split @ {currentSec.toFixed(1)}s
          </button>
        </div>
      </div>
      )}

      {tab === "basic" && (clip.kind === "text" ||
        clip.kind === "badge" ||
        clip.kind === "subtitle") && (
        <>
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-slate-400">
                {clip.kind === "subtitle"
                  ? "Subtitle Text (Hindi / English)"
                  : "Text (Hindi / English)"}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={translating !== null}
                  onClick={() => handleTranslateClipText("en")}
                  className="inline-flex items-center gap-0.5 rounded bg-indigo-700/80 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-indigo-600 disabled:opacity-50"
                  title="Translate to English"
                >
                  <Languages className="h-3 w-3" />
                  {translating === "en" ? "..." : "→ EN"}
                </button>
                <button
                  type="button"
                  disabled={translating !== null}
                  onClick={() => handleTranslateClipText("hi")}
                  className="inline-flex items-center gap-0.5 rounded bg-violet-700/80 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-violet-600 disabled:opacity-50"
                  title="Translate to Hindi"
                >
                  <Languages className="h-3 w-3" />
                  {translating === "hi" ? "..." : "→ हिंदी"}
                </button>
              </div>
            </div>
            <textarea
              ref={textAreaRef}
              autoFocus={!!textFocusTick}
              rows={3}
              value={clip.text}
              placeholder={
                clip.kind === "subtitle"
                  ? "Type subtitle here..."
                  : "Type text here..."
              }
              onClick={(e) => e.currentTarget.focus()}
              onChange={(e) => onUpdate({ text: e.target.value })}
              onKeyDown={(e) => {
                const k = e.key.toLowerCase();
                if ((e.ctrlKey || e.metaKey) && k === "enter") {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
              className="w-full rounded border border-slate-700 bg-slate-800 p-2 text-white focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <span className="text-slate-400">
              Style &amp; Shortcuts (Ctrl+B/I/U, Ctrl+[/], Ctrl+Shift+L/E/R)
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onUpdate({
                    fontWeight:
                      Number(clip.fontWeight ?? "700") >= 700 ? "400" : "800",
                  })
                }
                title="Bold (Ctrl+B)"
                className={`rounded border px-2.5 py-1 text-xs font-bold ${
                  clip.fontWeight === "800" || clip.fontWeight === "700"
                    ? "border-cyan-500 bg-cyan-600/30 text-cyan-200"
                    : "border-slate-700 bg-slate-800 text-slate-300"
                }`}
              >
                B
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdate({
                    fontStyle:
                      clip.fontStyle === "italic" ? "normal" : "italic",
                  })
                }
                title="Italic (Ctrl+I)"
                className={`rounded border px-2.5 py-1 text-xs italic ${
                  clip.fontStyle === "italic"
                    ? "border-cyan-500 bg-cyan-600/30 text-cyan-200"
                    : "border-slate-700 bg-slate-800 text-slate-300"
                }`}
              >
                I
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdate({
                    textDecoration:
                      clip.textDecoration === "underline" ? "" : "underline",
                  })
                }
                title="Underline (Ctrl+U)"
                className={`rounded border px-2.5 py-1 text-xs underline ${
                  clip.textDecoration === "underline"
                    ? "border-cyan-500 bg-cyan-600/30 text-cyan-200"
                    : "border-slate-700 bg-slate-800 text-slate-300"
                }`}
              >
                U
              </button>
              <select
                value={clip.align ?? "center"}
                onChange={(e) =>
                  onUpdate({
                    align: e.target.value as "left" | "center" | "right",
                  })
                }
                className="ml-auto rounded border border-slate-700 bg-slate-800 px-2 py-1 text-xs text-white"
              >
                <option value="left">Left</option>
                <option value="center">Center</option>
                <option value="right">Right</option>
              </select>
            </div>
          </div>
          <label className="block space-y-1">
            <span className="text-slate-400">Font Family</span>
            <select
              value={clip.fontFamily || "Noto Sans Devanagari"}
              onChange={(e) => onUpdate({ fontFamily: e.target.value })}
              className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1.5 text-white"
            >
              <option value="Noto Sans Devanagari">Noto Sans Devanagari</option>
              <option value="Mukta">Mukta</option>
              <option value="Hind">Hind</option>
              <option value="Rozha One">Rozha One</option>
              <option value="Kalam">Kalam</option>
              <option value="Poppins">Poppins</option>
              <option value="Inter">Inter</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-slate-400">Text Color</span>
              <div className="flex items-center gap-1">
                <input
                  type="color"
                  value={clip.fill || "#ffffff"}
                  onChange={(e) => onUpdate({ fill: e.target.value })}
                  className="h-8 w-full cursor-pointer rounded border border-slate-700 bg-slate-800 p-0.5"
                />
                <ColorDropperButton
                  onPick={(hex) => onUpdate({ fill: hex })}
                  title="Match text color from screen (Dropper)"
                />
              </div>
            </label>
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-slate-400">Background</span>
                <button
                  type="button"
                  onClick={() => {
                    const isNoBg = !clip.bgColor || clip.bgColor === "transparent";
                    onUpdate({
                      bgColor: isNoBg
                        ? clip.kind === "badge"
                          ? "#DC2626"
                          : "#090D16"
                        : clip.kind === "text"
                        ? ""
                        : "transparent",
                    });
                  }}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    !clip.bgColor || clip.bgColor === "transparent"
                      ? "bg-emerald-600/30 text-emerald-300 ring-1 ring-emerald-500/60"
                      : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  {!clip.bgColor || clip.bgColor === "transparent"
                    ? "No BG (Active)"
                    : "Remove BG"}
                </button>
              </div>
              <div className="flex items-center gap-1">
                <input
                  type="color"
                  value={
                    clip.bgColor && clip.bgColor.startsWith("#")
                      ? clip.bgColor
                      : "#000000"
                  }
                  onChange={(e) => onUpdate({ bgColor: e.target.value })}
                  className="h-8 w-full cursor-pointer rounded border border-slate-700 bg-slate-800 p-0.5"
                />
                <ColorDropperButton
                  onPick={(hex) => onUpdate({ bgColor: hex })}
                  title="Match background color from screen (Dropper)"
                />
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-slate-400">Font Size</span>
              <input
                type="number"
                min={14}
                max={160}
                value={clip.fontSize}
                onChange={(e) =>
                  onUpdate({ fontSize: Number(e.target.value) || 32 })
                }
                className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">Text Animation</span>
              <select
                value={clip.textAnimation}
                onChange={(e) =>
                  onUpdate({ textAnimation: e.target.value as TextAnimation })
                }
                className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white"
              >
                {TEXT_ANIMATION_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-slate-400">Text Effect</span>
            <select
              value={clip.textEffect ?? "none"}
              onChange={(e) =>
                onUpdate({ textEffect: e.target.value as TextEffect })
              }
              className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white"
            >
              {TEXT_EFFECT_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        </>
      )}

      {tab === "pos" && clip.kind !== "audio" && (
        <div className="space-y-1.5 border-t border-slate-800 pt-2">
          <span className="text-slate-400">Position &amp; Size (px)</span>
          <div className="grid grid-cols-4 gap-1.5">
            <label className="block space-y-0.5">
              <span className="text-[10px] text-slate-500">X</span>
              <input
                type="number"
                value={Math.round(clip.transform.x)}
                onChange={(e) =>
                  onUpdate({
                    transform: {
                      ...clip.transform,
                      x: Number(e.target.value) || 0,
                    },
                  })
                }
                className="w-full rounded border border-slate-700 bg-slate-800 px-1.5 py-1 text-white"
              />
            </label>
            <label className="block space-y-0.5">
              <span className="text-[10px] text-slate-500">Y</span>
              <input
                type="number"
                value={Math.round(clip.transform.y)}
                onChange={(e) =>
                  onUpdate({
                    transform: {
                      ...clip.transform,
                      y: Number(e.target.value) || 0,
                    },
                  })
                }
                className="w-full rounded border border-slate-700 bg-slate-800 px-1.5 py-1 text-white"
              />
            </label>
            <label className="block space-y-0.5">
              <span className="text-[10px] text-slate-500">W</span>
              <input
                type="number"
                min={20}
                value={Math.round(clip.transform.width)}
                onChange={(e) =>
                  onUpdate({
                    transform: {
                      ...clip.transform,
                      width: Math.max(20, Number(e.target.value) || 20),
                    },
                  })
                }
                className="w-full rounded border border-slate-700 bg-slate-800 px-1.5 py-1 text-white"
              />
            </label>
            <label className="block space-y-0.5">
              <span className="text-[10px] text-slate-500">H</span>
              <input
                type="number"
                min={20}
                value={Math.round(clip.transform.height)}
                onChange={(e) =>
                  onUpdate({
                    transform: {
                      ...clip.transform,
                      height: Math.max(20, Number(e.target.value) || 20),
                    },
                  })
                }
                className="w-full rounded border border-slate-700 bg-slate-800 px-1.5 py-1 text-white"
              />
            </label>
          </div>
        </div>
      )}

      {tab === "fx" && (
        <ClipEffectsPanel
          clip={clip}
          onUpdate={onUpdate}
          bgTolerance={bgTolerance}
          onBgToleranceChange={onBgToleranceChange}
          onRemoveBackground={onRemoveBackground}
          bgBusy={bgBusy}
        />
      )}

      {tab === "basic" && clip.kind === "shape" && (
        <div className="space-y-2 border-t border-slate-800 pt-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Shape Style
          </span>
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-slate-400">Shape</span>
              <select
                value={clip.shapeType ?? "rect"}
                onChange={(e) =>
                  onUpdate({ shapeType: e.target.value as ShapeType })
                }
                className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white"
              >
                <option value="rect">Rectangle</option>
                <option value="circle">Circle</option>
                <option value="triangle">Triangle</option>
                <option value="star">Star</option>
                <option value="heart">Heart</option>
                <option value="diamond">Diamond</option>
                <option value="arrow">Arrow</option>
                <option value="line">Line / Divider</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">Fill Color</span>
              <input
                type="color"
                value={clip.fill || "#EF4444"}
                onChange={(e) => onUpdate({ fill: e.target.value })}
                className="h-8 w-full cursor-pointer rounded border border-slate-700 bg-slate-800 p-0.5"
              />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <label className="block space-y-1">
              <span className="text-slate-400">Corner</span>
              <input
                type="number"
                min={0}
                max={200}
                value={clip.cornerRadius ?? 12}
                onChange={(e) =>
                  onUpdate({ cornerRadius: Math.max(0, Number(e.target.value) || 0) })
                }
                className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">Border</span>
              <input
                type="number"
                min={0}
                max={40}
                value={clip.borderWidth ?? 0}
                onChange={(e) =>
                  onUpdate({ borderWidth: Math.max(0, Number(e.target.value) || 0) })
                }
                className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">Border Color</span>
              <input
                type="color"
                value={clip.borderColor || "#ffffff"}
                onChange={(e) => onUpdate({ borderColor: e.target.value })}
                className="h-8 w-full cursor-pointer rounded border border-slate-700 bg-slate-800 p-0.5"
              />
            </label>
          </div>

          {/* Text inside Shape */}
          <div className="space-y-1.5 border-t border-slate-800 pt-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Text Inside Shape
            </span>
            <textarea
              rows={2}
              value={clip.text ?? ""}
              onChange={(e) => onUpdate({ text: e.target.value })}
              placeholder="Shape ke andar likhne ke liye text type karein..."
              className="w-full rounded border border-slate-700 bg-slate-800 p-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
            <div className="grid grid-cols-3 gap-2">
              <label className="block space-y-1">
                <span className="text-slate-400">Text Color</span>
                <input
                  type="color"
                  value={clip.bgColor || "#ffffff"}
                  onChange={(e) => onUpdate({ bgColor: e.target.value })}
                  className="h-8 w-full cursor-pointer rounded border border-slate-700 bg-slate-800 p-0.5"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-400">Font Size</span>
                <input
                  type="number"
                  min={10}
                  max={140}
                  value={clip.fontSize ?? 28}
                  onChange={(e) =>
                    onUpdate({
                      fontSize: Math.max(10, Math.min(140, Number(e.target.value) || 28)),
                    })
                  }
                  className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-400">Align</span>
                <select
                  value={clip.align ?? "center"}
                  onChange={(e) =>
                    onUpdate({
                      align: e.target.value as "left" | "center" | "right",
                    })
                  }
                  className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white"
                >
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </label>
            </div>
          </div>

          {/* Image inside Shape & Reposition */}
          <div className="space-y-2 border-t border-slate-800 pt-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Image Inside Shape
              </span>
              {clip.sourceUrl && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdate({
                      sourceUrl: "",
                      proxyUrl: "",
                      focalPoint: { x: 0.5, y: 0.5 },
                    })
                  }
                  className="rounded bg-rose-900/60 px-2 py-0.5 text-[10px] text-rose-200 hover:bg-rose-800"
                >
                  Remove Image
                </button>
              )}
            </div>
            <label className="flex w-full cursor-pointer items-center justify-center rounded bg-slate-800 py-1.5 text-xs font-medium text-sky-300 hover:bg-slate-700">
              {shapeImgUploading
                ? "Uploading image..."
                : clip.sourceUrl
                  ? "Change Image in Shape"
                  : "Add Image Inside Shape"}
              <input
                type="file"
                accept="image/*"
                disabled={shapeImgUploading}
                className="sr-only"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  setShapeImgUploading(true);
                  setShapeImgErr(null);
                  try {
                    const up = await uploadFileToCloudinary({ file: f });
                    onUpdate({
                      sourceUrl: up.secureUrl,
                      proxyUrl: up.secureUrl,
                      focalPoint: clip.focalPoint ?? { x: 0.5, y: 0.5 },
                    });
                  } catch (err) {
                    setShapeImgErr(
                      err instanceof Error ? err.message : "Image upload failed"
                    );
                  } finally {
                    setShapeImgUploading(false);
                  }
                }}
              />
            </label>
            {shapeImgErr && (
              <p className="text-[11px] text-rose-400">{shapeImgErr}</p>
            )}
            {clip.sourceUrl && (
              <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/60 p-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-300">
                    Reposition Image (drag or use sliders)
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdate({ focalPoint: { x: 0.5, y: 0.5 } })}
                    className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-sky-300 hover:bg-slate-700"
                  >
                    Center
                  </button>
                </div>
                <div
                  className="relative h-24 w-full cursor-crosshair overflow-hidden rounded border border-slate-700 bg-slate-900 touch-none"
                  onPointerDown={(e) => {
                    const el = e.currentTarget;
                    el.setPointerCapture(e.pointerId);
                    const apply = (clientX: number, clientY: number) => {
                      const rect = el.getBoundingClientRect();
                      const nx = Math.max(
                        0,
                        Math.min(1, (clientX - rect.left) / Math.max(1, rect.width))
                      );
                      const ny = Math.max(
                        0,
                        Math.min(1, (clientY - rect.top) / Math.max(1, rect.height))
                      );
                      onUpdate({
                        focalPoint: {
                          x: Number(nx.toFixed(2)),
                          y: Number(ny.toFixed(2)),
                        },
                      });
                    };
                    apply(e.clientX, e.clientY);
                    const onMove = (ev: PointerEvent) => apply(ev.clientX, ev.clientY);
                    const onUp = () => {
                      el.removeEventListener("pointermove", onMove);
                      el.removeEventListener("pointerup", onUp);
                      el.removeEventListener("pointercancel", onUp);
                    };
                    el.addEventListener("pointermove", onMove);
                    el.addEventListener("pointerup", onUp);
                    el.addEventListener("pointercancel", onUp);
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={clip.sourceUrl}
                    alt="Shape fill"
                    className="h-full w-full object-cover opacity-75 pointer-events-none"
                    style={{
                      objectPosition: `${Math.round((clip.focalPoint?.x ?? 0.5) * 100)}% ${Math.round((clip.focalPoint?.y ?? 0.5) * 100)}%`,
                    }}
                  />
                  <div
                    className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-amber-500 shadow"
                    style={{
                      left: `${Math.round((clip.focalPoint?.x ?? 0.5) * 100)}%`,
                      top: `${Math.round((clip.focalPoint?.y ?? 0.5) * 100)}%`,
                    }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <label className="space-y-0.5">
                    <span className="text-slate-400">
                      Horizontal ({Math.round((clip.focalPoint?.x ?? 0.5) * 100)}%)
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round((clip.focalPoint?.x ?? 0.5) * 100)}
                      onChange={(e) =>
                        onUpdate({
                          focalPoint: {
                            x: Number(e.target.value) / 100,
                            y: clip.focalPoint?.y ?? 0.5,
                          },
                        })
                      }
                      className="w-full"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-slate-400">
                      Vertical ({Math.round((clip.focalPoint?.y ?? 0.5) * 100)}%)
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round((clip.focalPoint?.y ?? 0.5) * 100)}
                      onChange={(e) =>
                        onUpdate({
                          focalPoint: {
                            x: clip.focalPoint?.x ?? 0.5,
                            y: Number(e.target.value) / 100,
                          },
                        })
                      }
                      className="w-full"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "audio" && (clip.kind === "video" || clip.kind === "audio") && (
        <div className="space-y-2 border-t border-slate-800 pt-2">
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-slate-400">Speed ({clip.speed}x)</span>
              <input
                type="range"
                min={0.25}
                max={4}
                step={0.05}
                value={clip.speed}
                onChange={(e) => {
                  const nextSpeed = Number(e.target.value);
                  onUpdate({
                    speed: nextSpeed,
                    durationSec: durationAfterSpeedChange(
                      clip.durationSec,
                      clip.speed,
                      nextSpeed
                    ),
                  });
                }}
                className="w-full"
              />
            </label>
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">
                  Volume ({Math.round(clip.volume * 100)}%)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdate({ volume: clip.volume > 0 ? 0 : 1 })
                  }
                  className="text-[10px] text-cyan-300 hover:underline"
                >
                  {clip.volume > 0 ? "Mute" : "Unmute"}
                </button>
              </div>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={clip.volume}
                onChange={(e) => onUpdate({ volume: Number(e.target.value) })}
                className="w-full"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-slate-400">
                Fade In ({clip.fadeInSec.toFixed(1)}s)
              </span>
              <input
                type="range"
                min={0}
                max={5}
                step={0.1}
                value={clip.fadeInSec}
                onChange={(e) => onUpdate({ fadeInSec: Number(e.target.value) })}
                className="w-full"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">
                Fade Out ({clip.fadeOutSec.toFixed(1)}s)
              </span>
              <input
                type="range"
                min={0}
                max={5}
                step={0.1}
                value={clip.fadeOutSec}
                onChange={(e) => onUpdate({ fadeOutSec: Number(e.target.value) })}
                className="w-full"
              />
            </label>
          </div>
          {clip.kind === "video" && (
            <button
              type="button"
              onClick={() => onUpdate({ freeze: !clip.freeze })}
              className={`rounded border px-2.5 py-1 text-[11px] font-medium ${
                clip.freeze
                  ? "border-cyan-500 bg-cyan-600/30 text-cyan-200"
                  : "border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              {clip.freeze ? "Freeze Frame: ON (at Trim In)" : "Freeze Frame"}
            </button>
          )}
        </div>
      )}

      {tab === "audio" && clip.kind === "audio" && (
        <label className="flex items-center gap-2 text-slate-300">
          <input
            type="checkbox"
            checked={clip.autoDucking}
            onChange={(e) => onUpdate({ autoDucking: e.target.checked })}
          />
          Auto-duck music under Voiceover
        </label>
      )}

      {tab === "basic" && (clip.kind === "image" || clip.kind === "video") && (
        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            <span className="text-slate-400">Fit Mode</span>
            <select
              value={clip.fitMode}
              onChange={(e) =>
                onUpdate({ fitMode: e.target.value as "fit" | "fill" })
              }
              className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white"
            >
              <option value="fill">Fill (Crop)</option>
              <option value="fit">Fit (Full)</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-slate-400">Media Label</span>
            <select
              value={clip.mediaLabel}
              onChange={(e) =>
                onUpdate({
                  mediaLabel: e.target.value as
                    | "none"
                    | "file_photo"
                    | "symbolic",
                })
              }
              className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white"
            >
              <option value="none">None</option>
              <option value="file_photo">फाइल फोटो</option>
              <option value="symbolic">प्रतीकात्मक तस्वीर</option>
            </select>
          </label>
        </div>
      )}

      {/* Keyframe at current playhead */}
      <div className="flex items-center justify-between border-t border-slate-800 pt-2">
        <span className="text-slate-400">
          Keyframes ({clip.keyframes.length})
        </span>
        <button
          type="button"
          onClick={() => {
            const localSec = Math.max(
              0,
              Number((currentSec - clip.startSec).toFixed(2))
            );
            onUpdate({
              keyframes: [
                ...clip.keyframes,
                {
                  timeSec: localSec,
                  x: clip.transform.x,
                  y: clip.transform.y,
                  scale: clip.transform.scale,
                  opacity: clip.transform.opacity,
                },
              ],
            });
          }}
          className="rounded bg-slate-800 px-2 py-1 text-[11px] hover:bg-slate-700"
        >
          + Keyframe @ {Math.max(0, currentSec - clip.startSec).toFixed(1)}s
        </button>
      </div>
      </div>
    </div>
  );
}

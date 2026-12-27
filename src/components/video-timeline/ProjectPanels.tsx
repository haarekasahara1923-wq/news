"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, FilePlus2, Film, FolderOpen, MoreVertical, Pencil, Search, Sparkles, Trash2, X } from "lucide-react";
import {
  EXPORT_QUALITY_LIST,
  getExportDimensions,
  type ExportQuality,
} from "@/lib/render/quality";
import {
  VIDEO_TEMPLATE_PRESETS,
} from "@/lib/video-timeline/presets";
import type { VideoRatio } from "@/lib/video-timeline/types";

export interface RecentVideoRow {
  id: string;
  legacyProjectId?: string | null;
  ratio: VideoRatio;
  templateId: string | null;
  updatedAt?: string | null;
  json: Record<string, unknown>;
}

function relativeTime(iso?: string | null): string {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  const diff = Math.max(0, Date.now() - t);
  const min = Math.round(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr} hr ago`;
  const day = Math.round(hr / 24);
  return `${day} day${day === 1 ? "" : "s"} ago`;
}

function rowTitle(row: RecentVideoRow): string {
  const meta = row.json?.meta as { title?: string } | undefined;
  return meta?.title?.trim() || "Untitled Video";
}

function rowClipCount(row: RecentVideoRow): number {
  const clips = row.json?.clips;
  return Array.isArray(clips) ? clips.length : 0;
}

export interface ProjectPreviewInfo {
  mediaKind: "video" | "image" | "text";
  mediaUrl: string | null;
  backgroundColor: string;
  headlineText: string;
  durationSec: number;
}

interface RawPreviewClip {
  kind?: string;
  trackId?: string;
  sourceUrl?: string;
  proxyUrl?: string;
  text?: string;
  startSec?: number;
  durationSec?: number;
}

export function extractProjectPreview(row: RecentVideoRow): ProjectPreviewInfo {
  const meta = (row.json?.meta ?? {}) as {
    title?: string;
    background?: string;
    backgroundImage?: string;
    durationSec?: number;
  };
  const clips = Array.isArray(row.json?.clips)
    ? (row.json.clips as RawPreviewClip[])
    : [];

  const baseVisual =
    clips.find(
      (c) =>
        (c.kind === "video" || c.kind === "image") &&
        c.trackId === "track-video" &&
        (c.proxyUrl || c.sourceUrl)
    ) ??
    clips.find(
      (c) =>
        (c.kind === "video" || c.kind === "image") &&
        (c.proxyUrl || c.sourceUrl)
    );

  const textClip = clips.find(
    (c) =>
      (c.kind === "text" || c.kind === "badge" || c.kind === "subtitle") &&
      typeof c.text === "string" &&
      c.text.trim().length > 0
  );

  const durationSec =
    typeof meta.durationSec === "number" && meta.durationSec > 0
      ? meta.durationSec
      : clips.reduce(
          (acc, c) =>
            Math.max(acc, (Number(c.startSec) || 0) + (Number(c.durationSec) || 0)),
          0
        );

  if (baseVisual) {
    const rawUrl = baseVisual.proxyUrl || baseVisual.sourceUrl || null;
    // Use lightweight JPEG poster for Cloudinary videos so opening 50 cards never saturates connections
    const cloudinaryPoster =
      baseVisual.kind === "video" &&
      rawUrl &&
      rawUrl.includes("res.cloudinary.com") &&
      rawUrl.includes("/video/upload/")
        ? rawUrl
            .replace("/video/upload/", "/video/upload/so_0.5,w_360,f_jpg,q_auto/")
            .replace(/\.(mp4|webm|mov|m4v)(\?.*)?$/i, ".jpg$2")
        : null;

    if (cloudinaryPoster) {
      return {
        mediaKind: "image",
        mediaUrl: cloudinaryPoster,
        backgroundColor: meta.background || "#0f172a",
        headlineText: textClip?.text?.trim() || rowTitle(row),
        durationSec,
      };
    }

    return {
      mediaKind: baseVisual.kind === "image" ? "image" : "video",
      mediaUrl: rawUrl,
      backgroundColor: meta.background || "#0f172a",
      headlineText: textClip?.text?.trim() || rowTitle(row),
      durationSec,
    };
  }

  if (meta.backgroundImage) {
    return {
      mediaKind: "image",
      mediaUrl: meta.backgroundImage,
      backgroundColor: meta.background || "#0f172a",
      headlineText: textClip?.text?.trim() || rowTitle(row),
      durationSec,
    };
  }

  return {
    mediaKind: "text",
    mediaUrl: null,
    backgroundColor: meta.background || "#0f172a",
    headlineText: textClip?.text?.trim() || rowTitle(row),
    durationSec,
  };
}

function formatDurationBadge(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

function LazyVideoThumb({
  src,
  fallbackTitle,
}: {
  src: string;
  fallbackTitle: string;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "120px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={hostRef} className="relative h-full w-full bg-slate-950">
      {!loaded && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-2 text-center">
          <Film className="mb-1 h-5 w-5 text-amber-300/80" />
          <span className="line-clamp-2 text-[10px] font-semibold text-white/85">
            {fallbackTitle}
          </span>
        </div>
      )}
      {visible && (
        <video
          src={src.includes("#") ? src : `${src}#t=0.5`}
          muted
          playsInline
          preload="metadata"
          onLoadedData={() => setLoaded(true)}
          className={`h-full w-full object-cover transition-opacity duration-200 ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
        />
      )}
    </div>
  );
}

export function RecentVideosModal(props: {
  open: boolean;
  currentId: string | null;
  onClose: () => void;
  onOpen: (row: RecentVideoRow) => void;
  onRenameCurrent?: (newTitle: string) => void;
}) {
  if (!props.open) return null;
  return <RecentVideosModalBody {...props} />;
}

function RecentVideosModalBody({
  currentId,
  onClose,
  onOpen,
  onRenameCurrent,
}: {
  open: boolean;
  currentId: string | null;
  onClose: () => void;
  onOpen: (row: RecentVideoRow) => void;
  onRenameCurrent?: (newTitle: string) => void;
}) {
  const [rows, setRows] = useState<RecentVideoRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [deletingOneId, setDeletingOneId] = useState<string | null>(null);
  const [actionCardId, setActionCardId] = useState<string | null>(null);
  const [renameCardId, setRenameCardId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [query, setQuery] = useState("");
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickIdRef = useRef<string | null>(null);

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pressStartRef.current = null;
  };

  useEffect(() => {
    return () => clearLongPress();
  }, []);

  const deleteSingleProject = async (row: RecentVideoRow) => {
    setDeletingOneId(row.id);
    setErr(null);
    try {
      const res = await fetch("/api/video-projects", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [row.id] }),
      });
      if (!res.ok) throw new Error("Failed to delete project");
      setRows((prev) => prev.filter((r) => r.id !== row.id));
      setSelectedIds((prev) => prev.filter((id) => id !== row.id));
      if (actionCardId === row.id) setActionCardId(null);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setDeletingOneId(null);
    }
  };

  const saveRenameProject = async (row: RecentVideoRow) => {
    const trimmed = renameValue.trim();
    if (!trimmed) {
      setErr("Project name cannot be empty");
      return;
    }
    setRenaming(true);
    setErr(null);
    try {
      const prevMeta = (row.json?.meta ?? {}) as Record<string, unknown>;
      const nextJson = {
        ...row.json,
        meta: {
          ...prevMeta,
          title: trimmed,
        },
      };
      const res = await fetch(`/api/video-projects/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ json: nextJson }),
      });
      if (!res.ok) throw new Error("Failed to rename project");
      setRows((prev) =>
        prev.map((r) => (r.id === row.id ? { ...r, json: nextJson } : r))
      );
      if (row.id === currentId) {
        onRenameCurrent?.(trimmed);
      }
      setRenameCardId(null);
      setActionCardId(null);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Rename failed");
    } finally {
      setRenaming(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    fetch("/api/video-projects?mine=1", { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw new Error("Could not load recent videos");
        return r.json();
      })
      .then((d: { videoProjects?: RecentVideoRow[] }) => {
        if (!cancelled) setRows(d.videoProjects ?? []);
      })
      .catch((e: unknown) => {
        if (!cancelled) setErr(e instanceof Error ? e.message : "Failed to load");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const visibleRows = query.trim()
    ? rows.filter((r) =>
        rowTitle(r).toLowerCase().includes(query.trim().toLowerCase())
      )
    : rows;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-4xl flex-col space-y-3 rounded-2xl border border-slate-700 bg-slate-900 p-4 text-xs text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <FolderOpen className="h-4 w-4 text-amber-400" />
              Your Work Library (Recent 50)
            </h2>
            <p className="text-[11px] text-slate-400">
              Tap to open • Long press (or right-click / ⋮) to Rename or Delete
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-800 p-1.5 hover:bg-slate-700"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!loading && !err && rows.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative min-w-[180px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter your saved works..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 py-1.5 pl-8 pr-2.5 text-xs text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSelectedIds((prev) =>
                    prev.length === visibleRows.length
                      ? []
                      : visibleRows.map((r) => r.id)
                  )
                }
                className="text-[11px] text-sky-400 hover:underline"
              >
                {selectedIds.length === visibleRows.length &&
                visibleRows.length > 0
                  ? "Clear Selection"
                  : "Select All"}
              </button>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={async () => {
                    setDeleting(true);
                    setErr(null);
                    try {
                      const res = await fetch("/api/video-projects", {
                        method: "DELETE",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ ids: selectedIds }),
                      });
                      if (!res.ok)
                        throw new Error("Failed to delete selected videos");
                      setRows((prev) =>
                        prev.filter((r) => !selectedIds.includes(r.id))
                      );
                      setSelectedIds([]);
                    } catch (e: unknown) {
                      setErr(
                        e instanceof Error ? e.message : "Bulk delete failed"
                      );
                    } finally {
                      setDeleting(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-600 disabled:opacity-50"
                >
                  <Trash2 className="h-3 w-3" />
                  {deleting
                    ? "Deleting..."
                    : `Delete Selected (${selectedIds.length})`}
                </button>
              )}
            </div>
          </div>
        )}

        {loading && (
          <p className="py-10 text-center text-slate-400">
            Loading your recent works...
          </p>
        )}
        {err && <p className="py-3 text-center text-rose-400">{err}</p>}
        {!loading && !err && rows.length === 0 && (
          <p className="py-10 text-center text-slate-400">
            No saved projects yet. Start editing or create one with “New Video”.
          </p>
        )}

        {!loading && !err && visibleRows.length > 0 && (
          <div className="grid max-h-[65vh] grid-cols-3 gap-2 overflow-y-auto pr-1">
            {visibleRows.map((row, i) => {
              const isCurrent = row.id === currentId;
              const checked = selectedIds.includes(row.id);
              const preview = extractProjectPreview(row);
              const showActions = actionCardId === row.id;
              const isRenaming = renameCardId === row.id;
              return (
                <div
                  key={row.id}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setRenameCardId(null);
                    setActionCardId(row.id);
                  }}
                  onPointerDown={(e) => {
                    if (isRenaming || showActions) return;
                    if (e.button !== 0 && e.pointerType === "mouse") return;
                    pressStartRef.current = { x: e.clientX, y: e.clientY };
                    clearLongPress();
                    pressStartRef.current = { x: e.clientX, y: e.clientY };
                    longPressTimerRef.current = setTimeout(() => {
                      suppressClickIdRef.current = row.id;
                      setRenameCardId(null);
                      setActionCardId(row.id);
                    }, 500);
                  }}
                  onPointerMove={(e) => {
                    if (!pressStartRef.current) return;
                    if (
                      Math.hypot(
                        e.clientX - pressStartRef.current.x,
                        e.clientY - pressStartRef.current.y
                      ) > 10
                    ) {
                      clearLongPress();
                    }
                  }}
                  onPointerUp={clearLongPress}
                  onPointerCancel={clearLongPress}
                  className={`group relative aspect-square w-full overflow-hidden rounded-xl border transition select-none ${
                    isCurrent
                      ? "border-cyan-500 bg-cyan-950/30 ring-1 ring-cyan-500/40"
                      : "border-slate-700 bg-slate-800/60 hover:border-sky-500"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      setSelectedIds((prev) =>
                        e.target.checked
                          ? [...prev, row.id]
                          : prev.filter((id) => id !== row.id)
                      )
                    }
                    aria-label={`Select ${rowTitle(row)}`}
                    className="absolute left-2 top-2 z-20 h-4 w-4 cursor-pointer accent-rose-500"
                  />

                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setRenameCardId(null);
                      setActionCardId((prev) =>
                        prev === row.id ? null : row.id
                      );
                    }}
                    className="absolute right-1.5 top-1.5 z-20 rounded-full bg-black/70 p-1 text-white/90 hover:bg-slate-700"
                    title="Rename or Delete"
                    aria-label={`Options for ${rowTitle(row)}`}
                  >
                    <MoreVertical className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (suppressClickIdRef.current === row.id) {
                        suppressClickIdRef.current = null;
                        return;
                      }
                      if (showActions || isRenaming) return;
                      onOpen(row);
                    }}
                    className="absolute inset-0 h-full w-full text-left"
                    style={{ backgroundColor: preview.backgroundColor }}
                  >
                    {preview.mediaKind === "image" && preview.mediaUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={preview.mediaUrl}
                        alt={rowTitle(row)}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform group-hover:scale-105"
                      />
                    ) : preview.mediaKind === "video" && preview.mediaUrl ? (
                      <LazyVideoThumb
                        src={preview.mediaUrl}
                        fallbackTitle={preview.headlineText}
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center p-2 text-center">
                        <Film className="mb-1 h-5 w-5 text-amber-300/85" />
                        <span className="line-clamp-3 text-[10px] font-semibold text-white/90">
                          {preview.headlineText}
                        </span>
                      </div>
                    )}

                    {(i === 0 || isCurrent) && (
                      <span
                        className={`pointer-events-none absolute left-8 top-2 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase text-white ${
                          isCurrent ? "bg-cyan-600" : "bg-emerald-600"
                        }`}
                      >
                        {isCurrent ? "Open" : "Latest"}
                      </span>
                    )}

                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent p-2 pt-6">
                      <div className="truncate text-xs font-semibold text-white">
                        {rowTitle(row)}
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[10px] text-slate-300">
                        <span>
                          {row.ratio} • {formatDurationBadge(preview.durationSec)}
                        </span>
                        <span>{relativeTime(row.updatedAt)}</span>
                      </div>
                    </div>
                  </button>

                  {/* Long-press / Right-click Action Overlay */}
                  {showActions && (
                    <div
                      className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 bg-slate-950/90 p-3 backdrop-blur-sm"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {isRenaming ? (
                        <form
                          className="w-full space-y-2"
                          onSubmit={(e) => {
                            e.preventDefault();
                            void saveRenameProject(row);
                          }}
                        >
                          <input
                            type="text"
                            autoFocus
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            placeholder="Enter project name..."
                            className="w-full rounded-lg border border-sky-500 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:outline-none"
                          />
                          <div className="flex items-center gap-1.5">
                            <button
                              type="submit"
                              disabled={renaming}
                              className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                            >
                              <Check className="h-3.5 w-3.5" />
                              {renaming ? "Saving..." : "Save"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRenameCardId(null);
                                setActionCardId(null);
                              }}
                              className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-[11px] text-slate-200 hover:bg-slate-700"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="w-full truncate text-center text-[11px] font-semibold text-slate-300">
                            {rowTitle(row)}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setRenameValue(rowTitle(row));
                              setRenameCardId(row.id);
                            }}
                            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-600 py-2 text-xs font-semibold text-white hover:bg-sky-500"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Rename
                          </button>
                          <button
                            type="button"
                            disabled={deletingOneId === row.id}
                            onClick={() => void deleteSingleProject(row)}
                            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-rose-600 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {deletingOneId === row.id ? "Deleting..." : "Delete"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setActionCardId(null)}
                            className="rounded-lg bg-slate-800 px-3 py-1 text-[11px] text-slate-300 hover:bg-slate-700"
                          >
                            Close
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

const RATIO_CARDS: Array<{
  id: VideoRatio;
  label: string;
  hint: string;
  w: number;
  h: number;
}> = [
  { id: "9:16", label: "Reel / Short", hint: "9:16 • 1080×1920", w: 36, h: 64 },
  { id: "16:9", label: "YouTube", hint: "16:9 • 1920×1080", w: 64, h: 36 },
  { id: "1:1", label: "Square", hint: "1:1 • 1080×1080", w: 48, h: 48 },
];

type NewVideoModalProps = {
  open: boolean;
  creating: boolean;
  defaultRatio: VideoRatio;
  onClose: () => void;
  onCreate: (opts: {
    title: string;
    ratio: VideoRatio;
    templateId: string;
    blank: boolean;
  }) => void;
};

export function NewVideoModal(props: NewVideoModalProps) {
  if (!props.open) return null;
  return <NewVideoModalBody {...props} />;
}

function NewVideoModalBody({
  creating,
  defaultRatio,
  onClose,
  onCreate,
}: NewVideoModalProps) {
  const [title, setTitle] = useState("");
  const [ratio, setRatio] = useState<VideoRatio>(defaultRatio);
  const [blank, setBlank] = useState(true);
  const [templateId, setTemplateId] = useState("V1");

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg space-y-3 rounded-xl border border-slate-700 bg-slate-900 p-4 text-xs text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-sm font-bold">
            <FilePlus2 className="h-4 w-4 text-emerald-400" />
            Start a New Video
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded bg-slate-800 p-1 hover:bg-slate-700"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <label className="block space-y-1">
          <span className="text-slate-400">1. Video name</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Gwalior school timing update"
            className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-2 text-white"
          />
        </label>

        <div className="space-y-1">
          <span className="text-slate-400">2. Screen size</span>
          <div className="grid grid-cols-3 gap-2">
            {RATIO_CARDS.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRatio(r.id)}
                className={`flex flex-col items-center gap-1.5 rounded border p-2 ${
                  ratio === r.id
                    ? "border-cyan-500 bg-cyan-950/40"
                    : "border-slate-700 bg-slate-800 hover:bg-slate-700"
                }`}
              >
                <span
                  className="rounded-sm border border-slate-400 bg-slate-700"
                  style={{ width: r.w * 0.6, height: r.h * 0.6 }}
                />
                <span className="font-semibold">{r.label}</span>
                <span className="text-[10px] text-slate-400">{r.hint}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <span className="text-slate-400">3. Start from</span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setBlank(true)}
              className={`rounded border p-2 text-left ${
                blank
                  ? "border-cyan-500 bg-cyan-950/40"
                  : "border-slate-700 bg-slate-800 hover:bg-slate-700"
              }`}
            >
              <span className="block font-semibold">Blank video</span>
              <span className="text-[10px] text-slate-400">
                Empty timeline — import your own video / photo
              </span>
            </button>
            <button
              type="button"
              onClick={() => setBlank(false)}
              className={`rounded border p-2 text-left ${
                !blank
                  ? "border-cyan-500 bg-cyan-950/40"
                  : "border-slate-700 bg-slate-800 hover:bg-slate-700"
              }`}
            >
              <span className="block font-semibold">News template</span>
              <span className="text-[10px] text-slate-400">
                Badge, headline &amp; ticker pre-placed
              </span>
            </button>
          </div>
          {!blank && (
            <select
              value={templateId}
              onChange={(e) => setTemplateId(e.target.value)}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-800 px-2 py-2 text-white"
            >
              {VIDEO_TEMPLATE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} • {p.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <button
          type="button"
          disabled={creating}
          onClick={() =>
            onCreate({
              title: title.trim() || "Untitled Video",
              ratio,
              templateId,
              blank,
            })
          }
          className="w-full rounded bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
        >
          {creating ? "Creating..." : "Create Video"}
        </button>
      </div>
    </div>
  );
}

const BG_SWATCHES = [
  "#090D16",
  "#000000",
  "#FFFFFF",
  "#DC2626",
  "#1D4ED8",
  "#059669",
  "#F59E0B",
  "#7C3AED",
  "#0F172A",
];

export function ProjectPanel({
  title,
  background,
  backgroundImage,
  uploading,
  onTitleChange,
  onBackgroundChange,
  onBackgroundImageChange,
  onPickBackgroundFile,
}: {
  title: string;
  background: string;
  backgroundImage?: string;
  uploading: boolean;
  onTitleChange: (v: string) => void;
  onBackgroundChange: (v: string) => void;
  onBackgroundImageChange: (v: string) => void;
  onPickBackgroundFile: (file: File) => void;
}) {
  return (
    <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
      <div className="rounded border border-sky-900 bg-sky-950/30 p-2 text-[11px] text-sky-200">
        Click any text, image, video or shape on the preview (or a clip on the
        timeline) to open its settings here.
      </div>

      <label className="block space-y-1">
        <span className="text-slate-400">Video name</span>
        <input
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1.5 text-white"
        />
      </label>

      <div className="space-y-1.5 border-t border-slate-800 pt-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Background changer
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {BG_SWATCHES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onBackgroundChange(c)}
              title={c}
              className={`h-6 w-6 rounded border ${
                background.toLowerCase() === c.toLowerCase()
                  ? "border-cyan-400 ring-2 ring-cyan-500"
                  : "border-slate-600"
              }`}
              style={{ backgroundColor: c }}
            />
          ))}
          <input
            type="color"
            value={/^#[0-9a-fA-F]{6}$/.test(background) ? background : "#090D16"}
            onChange={(e) => onBackgroundChange(e.target.value)}
            className="h-7 w-10 cursor-pointer rounded border border-slate-700 bg-slate-800 p-0.5"
            title="Custom colour"
          />
        </div>

        <label className="relative flex w-full cursor-pointer items-center justify-center rounded bg-slate-800 py-2 font-medium hover:bg-slate-700">
          {uploading ? "Uploading..." : "Set background image from device"}
          <input
            type="file"
            accept="image/*"
            disabled={uploading}
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onPickBackgroundFile(f);
              e.target.value = "";
            }}
          />
        </label>
        {backgroundImage && (
          <div className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={backgroundImage}
              alt="Background"
              className="h-12 w-20 rounded object-cover ring-1 ring-slate-700"
            />
            <button
              type="button"
              onClick={() => onBackgroundImageChange("")}
              className="rounded bg-rose-900/60 px-2 py-1 text-rose-200 hover:bg-rose-800"
            >
              Remove background image
            </button>
          </div>
        )}
        <p className="text-[10px] text-slate-500">
          The background shows behind photos / videos (e.g. when a clip is set to
          “fit”, or after a clip&apos;s background is removed).
        </p>
      </div>
    </div>
  );
}

export function ExportQualityModal(props: {
  open: boolean;
  ratio: VideoRatio;
  rendering: boolean;
  selectedQuality: ExportQuality;
  onSelectQuality: (q: ExportQuality) => void;
  onClose: () => void;
  onConfirm: (q: ExportQuality) => void;
}) {
  if (!props.open) return null;
  const {
    ratio,
    rendering,
    selectedQuality,
    onSelectQuality,
    onClose,
    onConfirm,
  } = props;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md space-y-3 rounded-2xl border border-slate-700 bg-slate-900 p-4 text-xs text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-sm font-bold">
            <Sparkles className="h-4 w-4 text-blue-400" />
            Select Export &amp; Gallery Quality
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-800 p-1.5 hover:bg-slate-700"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-[11px] text-slate-400">
          Choose the resolution to render, save to gallery, and download:
        </p>
        <div className="grid grid-cols-1 gap-2">
          {EXPORT_QUALITY_LIST.map((preset) => {
            const dims = getExportDimensions(ratio, preset.id);
            const active = selectedQuality === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectQuality(preset.id)}
                className={`flex items-center justify-between rounded-xl border p-3 text-left transition ${
                  active
                    ? "border-blue-500 bg-blue-950/50 ring-1 ring-blue-500/50"
                    : "border-slate-700 bg-slate-800/50 hover:border-slate-500"
                }`}
              >
                <div>
                  <div className="text-sm font-bold text-white">
                    {preset.label}
                  </div>
                  <div className="text-[11px] text-slate-400">{preset.hint}</div>
                </div>
                <span className="rounded-lg bg-slate-950 px-2.5 py-1 font-mono text-[11px] font-semibold text-sky-300">
                  {dims.width}×{dims.height}
                </span>
              </button>
            );
          })}
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-800 px-3 py-2 font-medium hover:bg-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={rendering}
            onClick={() => onConfirm(selectedQuality)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {rendering ? "Rendering..." : `Render ${selectedQuality}`}
          </button>
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import { Clock, FilePlus2, Film, Trash2, X } from "lucide-react";
import {
  VIDEO_TEMPLATE_PRESETS,
} from "@/lib/video-timeline/presets";
import type { VideoRatio } from "@/lib/video-timeline/types";

export interface RecentVideoRow {
  id: string;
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

export function RecentVideosModal(props: {
  open: boolean;
  currentId: string | null;
  onClose: () => void;
  onOpen: (row: RecentVideoRow) => void;
}) {
  if (!props.open) return null;
  return <RecentVideosModalBody {...props} />;
}

function RecentVideosModalBody({
  currentId,
  onClose,
  onOpen,
}: {
  open: boolean;
  currentId: string | null;
  onClose: () => void;
  onOpen: (row: RecentVideoRow) => void;
}) {
  const [rows, setRows] = useState<RecentVideoRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/video-projects")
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
            <Clock className="h-4 w-4 text-sky-400" />
            Recent / Last Edited Videos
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
        {loading && <p className="py-6 text-center text-slate-400">Loading...</p>}
        {err && <p className="py-3 text-center text-rose-400">{err}</p>}
        {!loading && !err && rows.length === 0 && (
          <p className="py-6 text-center text-slate-400">
            No saved videos yet. Create one with “New Video”.
          </p>
        )}
        {!loading && !err && rows.length > 0 && (
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() =>
                setSelectedIds((prev) =>
                  prev.length === rows.length ? [] : rows.map((r) => r.id)
                )
              }
              className="text-[11px] text-sky-400 hover:underline"
            >
              {selectedIds.length === rows.length ? "Clear Selection" : "Select All"}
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
                    if (!res.ok) throw new Error("Failed to delete selected videos");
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
        )}
        <ul className="max-h-80 space-y-1.5 overflow-y-auto">
          {rows.map((row, i) => {
            const isCurrent = row.id === currentId;
            const checked = selectedIds.includes(row.id);
            return (
              <li
                key={row.id}
                className={`flex items-center gap-2 rounded border px-2.5 py-2 ${
                  isCurrent
                    ? "border-cyan-600 bg-cyan-950/30"
                    : "border-slate-700 bg-slate-800/50"
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) =>
                    setSelectedIds((prev) =>
                      e.target.checked
                        ? [...prev, row.id]
                        : prev.filter((id) => id !== row.id)
                    )
                  }
                  aria-label={`Select ${rowTitle(row)}`}
                  className="h-4 w-4 shrink-0 cursor-pointer accent-rose-500"
                />
                <button
                  type="button"
                  onClick={() => onOpen(row)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left hover:opacity-90"
                >
                  <Film className="h-5 w-5 shrink-0 text-sky-400" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">
                      {rowTitle(row)}
                      {i === 0 && (
                        <span className="ml-2 rounded bg-emerald-700 px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                          Last edited
                        </span>
                      )}
                      {isCurrent && (
                        <span className="ml-2 rounded bg-cyan-700 px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                          Open now
                        </span>
                      )}
                    </span>
                    <span className="block text-[11px] text-slate-400">
                      {row.ratio} • {rowClipCount(row)} clips •{" "}
                      {relativeTime(row.updatedAt)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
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

"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Plus, Sparkles } from "lucide-react";
import {
  type DesignRatio,
  type DesignType,
  type GoonjDesign,
  goonjDesignSchema,
} from "@/lib/design-engine/types";
import {
  clearLastEditorRoute,
  markEditorSessionAlive,
  saveLastEditorRoute,
} from "@/lib/editor-session";

const KonvaCanvasEditor = dynamic(
  () => import("@/lib/design-engine/konva/KonvaCanvasEditor"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[calc(100vh-56px)] items-center justify-center bg-slate-950 text-sm text-slate-400">
        Loading Konva Canvas Editor...
      </div>
    ),
  }
);

interface DesignRecord {
  id: string;
  type: DesignType;
  ratio: DesignRatio;
  json: Record<string, unknown>;
  updatedAt: string;
}

export interface ProjectNewsBindings {
  headline?: string;
  subhead?: string;
  location?: string;
  date?: string;
  reporter?: string;
  photo1?: string;
  photo2?: string;
  [key: string]: string | undefined;
}

export function DesignEditorShell({ projectId }: { projectId: string }) {
  const [designs, setDesigns] = useState<DesignRecord[]>([]);
  const [activeDesignId, setActiveDesignId] = useState<string | null>(null);
  const [activeJson, setActiveJson] = useState<GoonjDesign | null>(null);
  const [newsBindings, setNewsBindings] = useState<ProjectNewsBindings>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingState, setSavingState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [creating, setCreating] = useState(false);
  const [showBlankModal, setShowBlankModal] = useState(false);
  const [blankWidth, setBlankWidth] = useState(1080);
  const [blankHeight, setBlankHeight] = useState(1080);
  const [blankBg, setBlankBg] = useState("#0F172A");

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const [designsRes, projectRes] = await Promise.all([
          fetch(`/api/designs?projectId=${encodeURIComponent(projectId)}`),
          fetch(`/api/projects/${encodeURIComponent(projectId)}`),
        ]);
        if (!designsRes.ok) throw new Error("Failed to load designs");
        const data = (await designsRes.json()) as { designs: DesignRecord[] };
        if (cancelled) return;

        if (projectRes.ok) {
          const pData = (await projectRes.json()) as {
            project?: {
              title?: string;
              textData?: Record<string, unknown>;
            };
            scenes?: Array<{
              kind?: string;
              playbackUrl?: string | null;
              originalUrl?: string | null;
            }>;
          };
          const td = pData.project?.textData ?? {};
          const imageScenes = (pData.scenes ?? []).filter(
            (s) => s.kind === "image" && (s.playbackUrl || s.originalUrl)
          );
          setNewsBindings({
            headline:
              (typeof td.headline === "string" && td.headline) ||
              pData.project?.title ||
              "",
            subhead: typeof td.subhead === "string" ? td.subhead : "",
            location: typeof td.location === "string" ? td.location : "जयपुर",
            date: new Date().toLocaleDateString("hi-IN"),
            reporter:
              typeof td.reporterName === "string" ? td.reporterName : "गूंज डेस्क",
            photo1:
              imageScenes[0]?.playbackUrl || imageScenes[0]?.originalUrl || undefined,
            photo2:
              imageScenes[1]?.playbackUrl || imageScenes[1]?.originalUrl || undefined,
          });
        }

        if (data.designs.length > 0) {
          setDesigns(data.designs);
          const first = data.designs[0];
          const parsed = goonjDesignSchema.safeParse(first.json);
          if (parsed.success) {
            setActiveDesignId(first.id);
            setActiveJson(parsed.data);
          }
        } else {
          const createRes = await fetch("/api/designs", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ projectId, type: "flyer", ratio: "1:1" }),
          });
          if (!createRes.ok) throw new Error("Failed to create starter design");
          const created = (await createRes.json()) as { design: DesignRecord };
          if (cancelled) return;
          const parsed = goonjDesignSchema.parse(created.design.json);
          setDesigns([created.design]);
          setActiveDesignId(created.design.id);
          setActiveJson(parsed);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to initialize designer"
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
  }, [projectId]);

  const handleCreateNew = async (type: DesignType, ratio: DesignRatio) => {
    setCreating(true);
    try {
      const res = await fetch("/api/designs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, type, ratio }),
      });
      if (!res.ok) throw new Error("Failed to create design");
      const { design } = (await res.json()) as { design: DesignRecord };
      const parsed = goonjDesignSchema.parse(design.json);
      setDesigns((prev) => [design, ...prev]);
      setActiveDesignId(design.id);
      setActiveJson(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
    } finally {
      setCreating(false);
    }
  };

  const handleAutosave = useCallback(
    async (json: GoonjDesign) => {
      if (!activeDesignId) return;
      setSavingState("saving");
      try {
        const res = await fetch(`/api/designs/${activeDesignId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ json }),
          keepalive: true,
        });
        if (!res.ok) throw new Error("Autosave failed");
        setSavingState("saved");
      } catch {
        setSavingState("error");
      }
    },
    [activeDesignId]
  );

  const handleSaveVersion = useCallback(
    async (json: GoonjDesign) => {
      if (!activeDesignId) return;
      setSavingState("saving");
      try {
        const res = await fetch(`/api/designs/${activeDesignId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ json, createVersion: true }),
        });
        if (!res.ok) throw new Error("Save version failed");
        setSavingState("saved");
      } catch {
        setSavingState("error");
      }
    },
    [activeDesignId]
  );

  const handleCreateBlank = async () => {
    const w = Math.min(4096, Math.max(300, Math.round(blankWidth) || 1080));
    const h = Math.min(4096, Math.max(300, Math.round(blankHeight) || 1080));
    const ratio: DesignRatio =
      w === 1080 && h === 1080
        ? "1:1"
        : w === 1080 && h === 1350
        ? "4:5"
        : w === 1080 && h === 1920
        ? "9:16"
        : w === 1280 && h === 720
        ? "16:9"
        : "custom";
    const blankDesign: GoonjDesign = {
      version: 1,
      type: w > h ? "thumbnail" : "flyer",
      ratio,
      width: w,
      height: h,
      background: {
        type: "solid",
        color: blankBg,
        gradientStart: blankBg,
        gradientEnd: blankBg,
      },
      layers: [],
    };
    setCreating(true);
    try {
      const res = await fetch("/api/designs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          type: blankDesign.type,
          ratio,
          json: blankDesign,
        }),
      });
      if (!res.ok) throw new Error("Failed to create blank canvas");
      const { design } = (await res.json()) as { design: DesignRecord };
      const parsed = goonjDesignSchema.parse(design.json);
      setDesigns((prev) => [design, ...prev]);
      setActiveDesignId(design.id);
      setActiveJson(parsed);
      setShowBlankModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Blank create failed");
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteDesigns = async (ids: string[]) => {
    if (ids.length === 0) return;
    const res = await fetch("/api/designs", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    });
    if (!res.ok) throw new Error("Failed to delete selected flyers");
    const remaining = designs.filter((d) => !ids.includes(d.id));
    if (remaining.length > 0) {
      setDesigns(remaining);
      if (activeDesignId && ids.includes(activeDesignId)) {
        const next = remaining[0];
        const parsed = goonjDesignSchema.safeParse(next.json);
        if (parsed.success) {
          setActiveDesignId(next.id);
          setActiveJson(parsed.data);
        }
      }
    } else {
      setDesigns([]);
      await handleCreateNew("flyer", "1:1");
    }
  };

  useEffect(() => {
    markEditorSessionAlive();
    saveLastEditorRoute(`/editor/${projectId}/design`, "Konva Canvas Studio");
  }, [projectId]);

  if (loading) {
    return (
      <div className="flex h-[calc(100vh-56px)] items-center justify-center bg-slate-950 text-sm text-slate-300">
        Initializing Flyer & Thumbnail Canvas...
      </div>
    );
  }

  if (error || !activeJson || !activeDesignId) {
    return (
      <div className="flex h-[calc(100vh-56px)] flex-col items-center justify-center gap-3 bg-slate-950 text-slate-200">
        <p className="text-sm text-rose-400">{error ?? "Unable to load canvas"}</p>
        <Link
          href={`/editor/${projectId}`}
          className="rounded bg-slate-800 px-3 py-1.5 text-xs hover:bg-slate-700"
        >
          Back to News Editor
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      {/* Compact single-row scrollable header on mobile */}
      <div className="flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap border-b border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200">
        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/admin"
            onClick={() => clearLastEditorRoute()}
            className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-slate-200 hover:bg-slate-700"
            title="Go to Home Dashboard"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Home</span>
          </Link>
          <Link
            href={`/editor/${projectId}`}
            onClick={() => clearLastEditorRoute()}
            className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-slate-200 hover:bg-slate-700"
          >
            <span className="hidden sm:inline">News Editor</span>
            <span className="sm:hidden">Scene</span>
          </Link>
          <span className="hidden md:inline-flex items-center gap-1 font-semibold text-sky-400">
            <Sparkles className="h-3.5 w-3.5" />
            My Portal Canvas Studio
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <select
            value={activeDesignId}
            onChange={(e) => {
              const found = designs.find((d) => d.id === e.target.value);
              if (found) {
                const parsed = goonjDesignSchema.safeParse(found.json);
                if (parsed.success) {
                  setActiveDesignId(found.id);
                  setActiveJson(parsed.data);
                }
              }
            }}
            className="rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-[11px]"
            aria-label="Select saved design"
          >
            {designs.map((d, i) => (
              <option key={d.id} value={d.id}>
                #{designs.length - i} • {d.type.toUpperCase()} ({d.ratio})
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={creating}
            onClick={() => setShowBlankModal(true)}
            className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2 py-1 font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Blank
          </button>

          <button
            type="button"
            disabled={creating}
            onClick={() => handleCreateNew("flyer", "1:1")}
            className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 hover:bg-slate-700 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Flyer
          </button>
          <button
            type="button"
            disabled={creating}
            onClick={() => handleCreateNew("thumbnail", "16:9")}
            className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 hover:bg-slate-700 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            YT Thumb
          </button>
        </div>
      </div>

      {/* Custom Blank Canvas Size Modal */}
      {showBlankModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm space-y-4 rounded-xl border border-slate-700 bg-slate-900 p-4 text-xs text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">New Blank Canvas (Custom Size)</h2>
              <button
                type="button"
                onClick={() => setShowBlankModal(false)}
                className="rounded bg-slate-800 px-2 py-1 hover:bg-slate-700"
              >
                ✕
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { label: "1:1 Square (1080×1080)", w: 1080, h: 1080 },
                { label: "4:5 Portrait (1080×1350)", w: 1080, h: 1350 },
                { label: "9:16 Story (1080×1920)", w: 1080, h: 1920 },
                { label: "16:9 YouTube (1280×720)", w: 1280, h: 720 },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setBlankWidth(p.w);
                    setBlankHeight(p.h);
                  }}
                  className={`rounded border px-2 py-1.5 text-left ${
                    blankWidth === p.w && blankHeight === p.h
                      ? "border-blue-500 bg-blue-950/50 text-white"
                      : "border-slate-700 bg-slate-800 text-slate-300"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="block space-y-1">
                <span className="text-slate-400">Width (px)</span>
                <input
                  type="number"
                  min={300}
                  max={4096}
                  value={blankWidth}
                  onChange={(e) => setBlankWidth(Number(e.target.value) || 1080)}
                  className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1.5 text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-400">Height (px)</span>
                <input
                  type="number"
                  min={300}
                  max={4096}
                  value={blankHeight}
                  onChange={(e) => setBlankHeight(Number(e.target.value) || 1080)}
                  className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1.5 text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-400">BG Color</span>
                <input
                  type="color"
                  value={blankBg}
                  onChange={(e) => setBlankBg(e.target.value)}
                  className="h-8 w-full cursor-pointer rounded border border-slate-700 bg-slate-800"
                />
              </label>
            </div>
            <button
              type="button"
              disabled={creating}
              onClick={handleCreateBlank}
              className="w-full rounded bg-emerald-600 py-2 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {creating ? "Creating..." : `Create Blank (${blankWidth}×${blankHeight})`}
            </button>
          </div>
        </div>
      )}

      <KonvaCanvasEditor
        key={activeDesignId}
        projectId={projectId}
        designId={activeDesignId}
        initialDesign={activeJson}
        newsBindings={newsBindings}
        savingState={savingState}
        savedDesigns={designs}
        onDeleteDesigns={handleDeleteDesigns}
        onSelectSavedDesign={(id) => {
          const found = designs.find((d) => d.id === id);
          if (found) {
            const parsed = goonjDesignSchema.safeParse(found.json);
            if (parsed.success) {
              setActiveDesignId(found.id);
              setActiveJson(parsed.data);
            }
          }
        }}
        onSaveAsNewFlyer={async (json) => {
          const res = await fetch("/api/designs", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              projectId,
              type: json.type,
              ratio: json.ratio,
              json,
            }),
          });
          if (res.ok) {
            const { design } = (await res.json()) as { design: DesignRecord };
            setDesigns((prev) => [design, ...prev]);
            setActiveDesignId(design.id);
            setActiveJson(json);
          }
        }}
        onAutosave={handleAutosave}
        onSaveVersion={handleSaveVersion}
      />
    </div>
  );
}

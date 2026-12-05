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
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-200">
        <div className="flex items-center gap-3">
          <Link
            href={`/editor/${projectId}`}
            className="inline-flex items-center gap-1 rounded bg-slate-800 px-2.5 py-1 text-slate-200 hover:bg-slate-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to News Editor
          </Link>
          <span className="inline-flex items-center gap-1 font-semibold text-sky-400">
            <Sparkles className="h-3.5 w-3.5" />
            Goonj Canvas Studio (Konva)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs"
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
            onClick={() => handleCreateNew("flyer", "1:1")}
            className="inline-flex items-center gap-1 rounded bg-slate-800 px-2.5 py-1 hover:bg-slate-700 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            New Flyer (1:1)
          </button>
          <button
            type="button"
            disabled={creating}
            onClick={() => handleCreateNew("thumbnail", "16:9")}
            className="inline-flex items-center gap-1 rounded bg-slate-800 px-2.5 py-1 hover:bg-slate-700 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            New YT Thumb (16:9)
          </button>
        </div>
      </div>

      <KonvaCanvasEditor
        key={activeDesignId}
        designId={activeDesignId}
        initialDesign={activeJson}
        newsBindings={newsBindings}
        savingState={savingState}
        savedDesigns={designs}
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

"use client";

import { useState } from "react";
import { Player } from "@remotion/player";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Film, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  VideoTemplateEngine,
  type VideoTemplateCode,
} from "@/remotion/video/VideoTemplateEngine";
import { DEFAULT_BRAND_PROPS } from "@/remotion/types";
import type { TemplateConfigJson } from "@/lib/validation/template";
import { downloadToDevice } from "@/lib/download-client";

interface SavedTemplate {
  id: string;
  code: string;
  name: string;
  kind: string;
  status: string;
  latestVersion: {
    version: number;
    configJson: TemplateConfigJson;
  } | null;
}

interface RenderJobItem {
  id: string;
  status: string;
  progress: number;
  export: { fileName: string; downloadUrl: string } | null;
}

export function TemplateStudio() {
  const queryClient = useQueryClient();
  const [code, setCode] = useState("V1_CUSTOM");
  const [name, setName] = useState("Goonj Breaking Custom");
  const [status, setStatus] = useState<"draft" | "published">("draft");
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [config, setConfig] = useState<TemplateConfigJson>({
    baseCode: "V1",
    primaryColor: "#1D4ED8",
    accentColor: "#F97316",
    fontFamily: "Noto Sans Devanagari",
    animationPreset: "fade",
    showTicker: true,
    showLocation: true,
    showReporterCredit: true,
    showWatermark: true,
    safePaddingPx: 36,
  });

  const { data } = useQuery<{ templates: SavedTemplate[] }>({
    queryKey: ["admin-templates"],
    queryFn: async () => {
      const res = await fetch("/api/templates");
      if (!res.ok) throw new Error("Failed to load templates");
      return res.json();
    },
  });

  const { data: jobStatus } = useQuery<{ job: RenderJobItem; export: RenderJobItem["export"] }>({
    queryKey: ["template-render-job", activeJobId],
    enabled: Boolean(activeJobId),
    refetchInterval: (q) => {
      const st = q.state.data?.job?.status;
      return st === "done" || st === "failed" || st === "cancelled" ? false : 3000;
    },
    queryFn: async () => {
      const res = await fetch(`/api/render/${activeJobId}`);
      if (!res.ok) throw new Error("Failed to poll");
      return res.json();
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (nextStatus?: "draft" | "published") => {
      const res = await fetch("/api/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          name,
          kind: "video",
          status: nextStatus ?? status,
          config,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to save template");
      return json;
    },
    onSuccess: (_, nextStatus) => {
      if (nextStatus) setStatus(nextStatus);
      queryClient.invalidateQueries({ queryKey: ["admin-templates"] });
    },
  });

  const previewProps = {
    templateCode: config.baseCode as VideoTemplateCode,
    aspectRatio: "9:16" as const,
    headline: "जयपुर में तेज़ बारिश: मुख्य सड़कों पर भरा पानी, प्रशासन अलर्ट",
    tickerText: config.showTicker
      ? "ताज़ा अपडेट: गूंज न्यूज़ पर सबसे तेज़ और विश्वसनीय ख़बरें"
      : "",
    location: config.showLocation ? "जयपुर" : "",
    dateText: "01 दिसंबर 2026",
    reporterName: "गूंज डेस्क",
    showReporterCredit: config.showReporterCredit,
    scenes: [],
    brand: {
      ...DEFAULT_BRAND_PROPS,
      primaryColor: config.primaryColor,
      accentColor: config.accentColor,
    },
  };

  const renderOutputMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          compositionId: "GoonjVideoProject",
          kind: "video",
          aspectRatio: "9:16",
          format: "mp4",
          inputProps: previewProps,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Render failed");
      return json.job.id as string;
    },
    onSuccess: (jobId) => setActiveJobId(jobId),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Layers className="h-6 w-6 text-primary" />
          Template Studio
        </h1>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="accent"
            disabled={renderOutputMutation.isPending}
            onClick={() => renderOutputMutation.mutate()}
          >
            <Film className="h-4 w-4" />
            {renderOutputMutation.isPending ? "Starting..." : "Render Output (MP4)"}
          </Button>
          {jobStatus?.job?.status === "done" && jobStatus.export && (
            <Button
              size="sm"
              variant="default"
              onClick={() =>
                void downloadToDevice(
                  jobStatus.export!.downloadUrl,
                  jobStatus.export!.fileName
                )
              }
            >
              <Download className="h-4 w-4" />
              Save to Device
            </Button>
          )}
        </div>
      </div>

      {activeJobId && jobStatus?.job && jobStatus.job.status !== "done" && (
        <div className="rounded-lg border border-primary/30 bg-primary/10 px-4 py-2 text-xs">
          Rendering output: {jobStatus.job.status.toUpperCase()} ({jobStatus.job.progress}%)
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-base">Customize Preset</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Template Code</Label>
                <Input value={code} onChange={(e) => setCode(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Base Preset (V1–V12)</Label>
                <select
                  className="flex h-10 w-full rounded-lg border border-border bg-card px-2 text-sm"
                  value={config.baseCode}
                  onChange={(e) => setConfig({ ...config, baseCode: e.target.value })}
                >
                  {Array.from({ length: 12 }, (_, i) => `V${i + 1}`).map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <Label>Template Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Primary Colour</Label>
                <Input
                  type="color"
                  value={config.primaryColor}
                  onChange={(e) =>
                    setConfig({ ...config, primaryColor: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Accent Colour</Label>
                <Input
                  type="color"
                  value={config.accentColor}
                  onChange={(e) =>
                    setConfig({ ...config, accentColor: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs pt-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.showTicker}
                  onChange={(e) =>
                    setConfig({ ...config, showTicker: e.target.checked })
                  }
                />
                Show Ticker
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.showLocation}
                  onChange={(e) =>
                    setConfig({ ...config, showLocation: e.target.checked })
                  }
                />
                Show Location
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.showReporterCredit}
                  onChange={(e) =>
                    setConfig({ ...config, showReporterCredit: e.target.checked })
                  }
                />
                Show Reporter Credit
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.showWatermark}
                  onChange={(e) =>
                    setConfig({ ...config, showWatermark: e.target.checked })
                  }
                />
                Show Watermark
              </label>
            </div>

            <div className="flex gap-2 pt-2">
              <Button
                variant="outline"
                disabled={saveMutation.isPending}
                onClick={() => saveMutation.mutate("draft")}
              >
                Save Draft
              </Button>
              <Button
                variant="accent"
                disabled={saveMutation.isPending}
                onClick={() => saveMutation.mutate("published")}
              >
                Publish Version
              </Button>
            </div>
          </CardContent>
        </Card>

        <div className="lg:col-span-7 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Sample Hindi Preview</CardTitle>
            </CardHeader>
            <CardContent className="flex justify-center bg-muted/30 p-4 rounded-b-xl">
              <div className="w-full max-w-[340px] overflow-hidden rounded-xl border border-border shadow">
                <Player
                  component={VideoTemplateEngine}
                  inputProps={previewProps}
                  durationInFrames={150}
                  compositionWidth={1080}
                  compositionHeight={1920}
                  fps={30}
                  controls
                  style={{ width: "100%" }}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Saved Custom Templates</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {(data?.templates ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground">No custom templates saved yet.</p>
              ) : (
                (data?.templates ?? []).map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between rounded-lg border border-border p-2.5 text-xs"
                  >
                    <div>
                      <span className="font-semibold">{t.name}</span>{" "}
                      <span className="font-mono text-muted-foreground">({t.code})</span>
                    </div>
                    <Badge variant={t.status === "published" ? "success" : "muted"}>
                      {t.status.toUpperCase()} v{t.latestVersion?.version ?? 1}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

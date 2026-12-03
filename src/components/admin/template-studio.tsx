"use client";

import { useState } from "react";
import { Player } from "@remotion/player";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Film, Layers, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  VideoTemplateEngine,
  type SceneInput,
  type VideoTemplateCode,
} from "@/remotion/video/VideoTemplateEngine";
import { DEFAULT_BRAND_PROPS, getDimensions, type AspectRatio } from "@/remotion/types";
import type { TemplateConfigJson } from "@/lib/validation/template";
import { uploadFileToCloudinary } from "@/lib/upload-client";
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
  errorMessage?: string | null;
  export: { fileName: string; downloadUrl: string } | null;
}

export function TemplateStudio() {
  const queryClient = useQueryClient();
  const [code, setCode] = useState("V1_CUSTOM");
  const [name, setName] = useState("Goonj Breaking Custom");
  const [status, setStatus] = useState<"draft" | "published">("draft");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("9:16");
  const [headline, setHeadline] = useState(
    "जयपुर में तेज़ बारिश: मुख्य सड़कों पर भरा पानी, प्रशासन अलर्ट"
  );
  const [scenes, setScenes] = useState<SceneInput[]>([]);
  const [voiceoverUrl, setVoiceoverUrl] = useState("");
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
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

  const { data: jobStatus } = useQuery<{
    job: RenderJobItem;
    export: RenderJobItem["export"];
  }>({
    queryKey: ["template-render-job", activeJobId],
    enabled: Boolean(activeJobId),
    refetchInterval: (q) => {
      const st = q.state.data?.job?.status;
      return st === "done" || st === "failed" || st === "cancelled" ? false : 3000;
    },
    queryFn: async () => {
      const res = await fetch(`/api/render/${activeJobId}`);
      if (!res.ok) throw new Error("Failed to poll render status");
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

  const handleDeviceFiles = async (files: FileList | File[]) => {
    setUploadError(null);
    const list = Array.from(files);
    for (const file of list) {
      if (!file.type.startsWith("video/") && !file.type.startsWith("image/")) {
        setUploadError("Please select a Video or Photo file from your device.");
        continue;
      }
      setUploadingSlot("media");
      setUploadProgress(0);
      try {
        const res = await uploadFileToCloudinary({
          file,
          onProgress: (p) => setUploadProgress(p),
        });
        const newScene: SceneInput = {
          id: `tpl-sc-${Date.now()}`,
          kind: res.kind === "video" ? "video" : "image",
          url: res.playbackUrl || res.originalUrl,
          durationSec: res.durationSec
            ? Math.min(60, Math.max(3, Math.round(res.durationSec)))
            : 5,
          fitMode: "fit",
          kenBurnsPreset: "zoom_in",
          originalVolume: 0.9,
        };
        setScenes((prev) => [...prev, newScene]);
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : "Upload failed");
      } finally {
        setUploadingSlot(null);
      }
    }
  };

  const dims = getDimensions(aspectRatio);
  const totalFrames = Math.max(
    150,
    Math.round(scenes.reduce((acc, s) => acc + (s.durationSec || 5), 0) * 30)
  );

  const previewProps = {
    templateCode: config.baseCode as VideoTemplateCode,
    aspectRatio,
    headline,
    tickerText: config.showTicker
      ? "ताज़ा अपडेट: गूंज न्यूज़ पर सबसे तेज़ और विश्वसनीय ख़बरें"
      : "",
    location: config.showLocation ? "जयपुर" : "",
    dateText: new Date().toLocaleDateString("hi-IN"),
    reporterName: "गूंज डेस्क",
    showReporterCredit: config.showReporterCredit,
    scenes,
    voiceoverUrl: voiceoverUrl || undefined,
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
          aspectRatio,
          format: "mp4",
          inputProps: previewProps,
        }),
      });
      const rawText = await res.text();
      let parsed: { error?: string; job?: { id: string } } = {};
      try {
        parsed = JSON.parse(rawText);
      } catch {
        throw new Error(
          "Video render requires Vercel Blob & Sandbox tokens configured in Vercel."
        );
      }
      if (!res.ok || !parsed.job?.id) {
        throw new Error(parsed.error || "Video render failed");
      }
      return parsed.job.id;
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
            {renderOutputMutation.isPending ? "Starting..." : "Render Video (MP4)"}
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
              Save Video to Device
            </Button>
          )}
        </div>
      </div>

      {renderOutputMutation.isError && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2 text-xs text-destructive">
          {(renderOutputMutation.error as Error).message}
        </div>
      )}

      {activeJobId && jobStatus?.job && jobStatus.job.status !== "done" && (
        <div className="rounded-lg border border-primary/30 bg-primary/10 px-4 py-2 text-xs">
          Video render status: {jobStatus.job.status.toUpperCase()} ({jobStatus.job.progress}%)
          {jobStatus.job.errorMessage && (
            <span className="ml-2 text-destructive">{jobStatus.job.errorMessage}</span>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-base">Add Media & Customize Preset</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {/* Drag & Drop + Device Gallery Video/Photo Upload */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files?.length) {
                  void handleDeviceFiles(e.dataTransfer.files);
                }
              }}
              className={`rounded-xl border-2 border-dashed p-4 text-center transition-colors ${
                isDragging
                  ? "border-accent bg-accent/10"
                  : "border-primary/40 bg-primary/5"
              }`}
            >
              <p className="text-xs font-semibold mb-2">
                Drag & Drop Video / Photo here, or select from Device Gallery
              </p>
              <label className="inline-flex items-center gap-2 cursor-pointer rounded-lg bg-primary text-primary-foreground px-4 py-2 text-xs font-semibold hover:bg-primary/90">
                <Upload className="h-4 w-4" />
                <span>
                  {uploadingSlot === "media"
                    ? `Uploading (${uploadProgress}%)...`
                    : "Choose Video / Photo from Device"}
                </span>
                <input
                  type="file"
                  multiple
                  accept="video/*,image/*"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) {
                      void handleDeviceFiles(e.target.files);
                      e.target.value = "";
                    }
                  }}
                />
              </label>
              {uploadError && (
                <p className="text-xs text-destructive mt-2">{uploadError}</p>
              )}
            </div>

            {scenes.length > 0 && (
              <div className="space-y-1.5">
                <Label>Added Media Scenes ({scenes.length})</Label>
                {scenes.map((sc, i) => (
                  <div
                    key={sc.id}
                    className="flex items-center justify-between rounded-lg border border-border px-3 py-1.5 text-xs"
                  >
                    <span>
                      Scene {i + 1}: {sc.kind.toUpperCase()} ({sc.durationSec}s)
                    </span>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() =>
                        setScenes(scenes.filter((_, idx) => idx !== i))
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1">
              <Label>Voiceover Audio from Device (Optional)</Label>
              <label className="flex h-10 items-center gap-2 cursor-pointer rounded-lg border border-border bg-card px-3 text-xs font-medium hover:bg-muted">
                <Upload className="h-4 w-4 text-primary" />
                <span>
                  {uploadingSlot === "audio"
                    ? `Uploading (${uploadProgress}%)...`
                    : voiceoverUrl
                      ? "Voiceover Selected ✓"
                      : "Choose Audio from Device"}
                </span>
                <input
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setUploadingSlot("audio");
                    setUploadProgress(0);
                    try {
                      const res = await uploadFileToCloudinary({
                        file: f,
                        onProgress: (p) => setUploadProgress(p),
                      });
                      setVoiceoverUrl(res.originalUrl);
                    } finally {
                      setUploadingSlot(null);
                    }
                  }}
                />
              </label>
            </div>

            <div className="space-y-1">
              <Label>Headline</Label>
              <Input
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <Label>Base (V1–V12)</Label>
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
              <div className="space-y-1">
                <Label>Ratio</Label>
                <select
                  className="flex h-10 w-full rounded-lg border border-border bg-card px-2 text-sm"
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                >
                  <option value="9:16">9:16</option>
                  <option value="16:9">16:9</option>
                  <option value="1:1">1:1</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label>Code</Label>
                <Input value={code} onChange={(e) => setCode(e.target.value)} />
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
              <CardTitle className="text-base">
                Live Video Preview ({dims.width} × {dims.height})
              </CardTitle>
            </CardHeader>
            <CardContent className="flex justify-center bg-muted/30 p-4 rounded-b-xl">
              <div className="w-full max-w-[360px] overflow-hidden rounded-xl border border-border shadow">
                <Player
                  component={VideoTemplateEngine}
                  inputProps={previewProps}
                  durationInFrames={totalFrames}
                  compositionWidth={dims.width}
                  compositionHeight={dims.height}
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
                <p className="text-xs text-muted-foreground">
                  No custom templates saved yet.
                </p>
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

"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Player } from "@remotion/player";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  RefreshCw,
  Save,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MediaUploader } from "@/components/shared/media-uploader";
import { AiTextPanel } from "@/components/editor/ai-text-panel";
import { VoiceStudio, type SubtitleSegment } from "@/components/editor/voice-studio";
import { SafetyPanel } from "@/components/editor/safety-panel";
import { downloadToDevice } from "@/lib/download-client";
import type { BlurBoxKeyframe } from "@/remotion/video/VideoTemplateEngine";
import {
  VideoTemplateEngine,
  type SceneInput,
  type VideoTemplateCode,
} from "@/remotion/video/VideoTemplateEngine";
import { DEFAULT_BRAND_PROPS, getDimensions, type AspectRatio } from "@/remotion/types";
import type { MediaAttachmentInput } from "@/lib/validation/submission";

const STEPS = [
  { num: 1, label: "News" },
  { num: 2, label: "Media" },
  { num: 3, label: "Template" },
  { num: 4, label: "AI Text" },
  { num: 5, label: "Voice" },
  { num: 6, label: "Preview" },
  { num: 7, label: "Safety" },
  { num: 8, label: "Export" },
];

const VIDEO_TEMPLATES: Array<{ code: VideoTemplateCode; name: string }> = [
  { code: "V1", name: "V1 Breaking News" },
  { code: "V2", name: "V2 Top Headline" },
  { code: "V3", name: "V3 Ground Report" },
  { code: "V4", name: "V4 Byte / Interview" },
  { code: "V5", name: "V5 Photo Story" },
  { code: "V6", name: "V6 Top 5" },
  { code: "V7", name: "V7 Local City News" },
  { code: "V8", name: "V8 Crime / Alert" },
  { code: "V9", name: "V9 Politics" },
  { code: "V10", name: "V10 Education & Jobs" },
  { code: "V11", name: "V11 Culture / Event" },
  { code: "V12", name: "V12 Sports / Weather" },
];

interface EditorData {
  project: {
    id: string;
    title: string;
    activeStep: number;
    language: "hi" | "hinglish" | "en";
    tone: "serious" | "neutral" | "energetic";
    textData: Record<string, unknown>;
    safetyApproved: boolean;
  };
  scenes: Array<{
    id: string;
    mediaAssetId: string | null;
    kind: "image" | "video" | null;
    originalUrl: string | null;
    playbackUrl: string | null;
    durationSec: string | null;
    trimStartSec: string | null;
    kenBurnsPreset: string | null;
    transition: string | null;
    caption: string | null;
    fitMode: string;
    originalVolume: string | null;
    mediaLabel: string | null;
  }>;
  renderJobs: Array<{
    id: string;
    compositionId: string;
    aspectRatio: string;
    format: string;
    status: "queued" | "rendering" | "uploading" | "done" | "failed" | "cancelled";
    progress: number;
    errorMessage: string | null;
    export: { fileName: string; downloadUrl: string } | null;
  }>;
  brand: {
    channelName: string;
    tagline: string | null;
    primaryColor: string;
    accentColor: string;
    phones: string | null;
    website: string | null;
  } | null;
}

export function NewsEditor({ projectId }: { projectId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<EditorData>({
    queryKey: ["editor-project", projectId],
    queryFn: async () => {
      const res = await fetch(`/api/projects/${projectId}`);
      if (!res.ok) throw new Error("Failed to load project");
      return res.json();
    },
    refetchInterval: (q) => {
      const jobs = q.state.data?.renderJobs ?? [];
      const active = jobs.some(
        (j) => j.status === "queued" || j.status === "rendering" || j.status === "uploading"
      );
      return active ? 4000 : false;
    },
  });

  const [stepOverride, setStepOverride] = useState<number | null>(null);
  const [textDraft, setTextDraft] = useState<Record<string, unknown> | null>(null);
  const [scenesDraft, setScenesDraft] = useState<SceneInput[] | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const serverText = data?.project.textData ?? {};
  const textData = textDraft ?? serverText;

  const serverScenes: SceneInput[] = (data?.scenes ?? []).map((s) => ({
    id: s.id,
    kind: s.kind === "video" ? "video" : "image",
    url: s.playbackUrl || s.originalUrl || "",
    durationSec: Number(s.durationSec ?? 5),
    trimStartSec: Number(s.trimStartSec ?? 0),
    kenBurnsPreset: (s.kenBurnsPreset as SceneInput["kenBurnsPreset"]) ?? "zoom_in",
    caption: s.caption ?? "",
    fitMode: s.fitMode === "fill" ? "fill" : "fit",
    originalVolume: Number(s.originalVolume ?? 0.8),
    mediaLabel: (s.mediaLabel as SceneInput["mediaLabel"]) ?? "none",
  }));

  const scenes = scenesDraft ?? serverScenes;
  const activeStep = stepOverride ?? data?.project.activeStep ?? 1;

  const templateCode =
    (textData.templateCode as VideoTemplateCode) ?? "V1";
  const aspectRatio = (textData.aspectRatio as AspectRatio) ?? "9:16";
  const headline = String(textData.headline ?? data?.project.title ?? "");
  const tickerText = String(
    textData.tickerText ?? "ताज़ा और विश्वसनीय ख़बरों के लिए गूंज से जुड़ें"
  );
  const location = String(textData.location ?? "");
  const reporterName = String(textData.reporterName ?? "गूंज डेस्क");
  const voiceoverUrl = String(textData.voiceoverUrl ?? "");
  const speakerName = String(textData.speakerName ?? "");
  const speakerRole = String(textData.speakerRole ?? "");

  const brandProps = data?.brand
    ? {
        channelName: data.brand.channelName,
        tagline: data.brand.tagline ?? "",
        primaryColor: data.brand.primaryColor,
        accentColor: data.brand.accentColor,
        phones: data.brand.phones ?? "",
        website: data.brand.website ?? "",
      }
    : DEFAULT_BRAND_PROPS;

  const videoProps = {
    templateCode,
    aspectRatio,
    headline,
    tickerText,
    location,
    dateText: new Date().toLocaleDateString("hi-IN"),
    reporterName,
    showReporterCredit: true,
    speakerName,
    speakerRole,
    scenes: scenes.filter((s) => Boolean(s.url)),
    voiceoverUrl: voiceoverUrl || undefined,
    musicUrl: String(textData.musicUrl ?? "") || undefined,
    musicVolume: Number(textData.musicVolume ?? 0.18),
    subtitles: Array.isArray(textData.subtitles)
      ? (textData.subtitles as SubtitleSegment[])
      : [],
    burnInSubtitles: textData.burnInSubtitles !== false,
    blurBoxes: Array.isArray(textData.blurBoxes)
      ? (textData.blurBoxes as BlurBoxKeyframe[])
      : [],
    brand: brandProps,
  };

  const dims = getDimensions(aspectRatio);
  const totalFrames = Math.max(
    150,
    Math.round(
      videoProps.scenes.reduce((acc, s) => acc + (s.durationSec || 5), 0) * 30
    )
  );

  const saveMutation = useMutation({
    mutationFn: async (nextStep?: number) => {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: headline || data?.project.title,
          activeStep: nextStep ?? activeStep,
          textData,
          scenes: scenes.map((s) => ({
            kind: s.kind,
            url: s.url,
            durationSec: s.durationSec,
            trimStartSec: s.trimStartSec ?? 0,
            kenBurnsPreset: s.kenBurnsPreset ?? "zoom_in",
            caption: s.caption ?? "",
            fitMode: s.fitMode ?? "fit",
            originalVolume: s.originalVolume ?? 0.8,
            mediaLabel: s.mediaLabel ?? "none",
          })),
        }),
      });
      if (!res.ok) throw new Error("Failed to save");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["editor-project", projectId] });
    },
  });

  const duplicateMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ duplicateProjectId: projectId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Duplicate failed");
      return json.project.id as string;
    },
    onSuccess: (newId) => {
      router.push(`/editor/${newId}`);
    },
  });

  const renderMutation = useMutation({
    mutationFn: async (payload: {
      compositionId: "GoonjVideoProject" | "GoonjYtThumb";
      kind: "video" | "thumbnail";
      ratio: AspectRatio;
      format: "mp4" | "png";
    }) => {
      await saveMutation.mutateAsync();
      const res = await fetch("/api/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          compositionId: payload.compositionId,
          kind: payload.kind,
          aspectRatio: payload.ratio,
          format: payload.format,
          inputProps:
            payload.compositionId === "GoonjYtThumb"
              ? {
                  headline,
                  badgeText: "बड़ी ख़बर",
                  imageUrl: videoProps.scenes[0]?.url,
                  brand: brandProps,
                }
              : { ...videoProps, aspectRatio: payload.ratio },
        }),
      });
      const rawText = await res.text();
      let json: { error?: string } = {};
      try {
        json = JSON.parse(rawText);
      } catch {
        throw new Error(
          "Render requires Vercel Blob & Sandbox tokens configured in Vercel."
        );
      }
      if (!res.ok) throw new Error(json.error ?? "Render failed");
      return json;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["editor-project", projectId] });
    },
  });

  const updateText = (patch: Record<string, unknown>) => {
    setTextDraft({ ...textData, ...patch });
  };

  const moveScene = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= scenes.length) return;
    const copy = [...scenes];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    setScenesDraft(copy);
  };

  const addUploadedMedia = (items: MediaAttachmentInput[]) => {
    const latest = items[items.length - 1];
    if (!latest) return;
    const nextScene: SceneInput = {
      id: `sc-${Date.now()}`,
      kind: latest.kind === "video" ? "video" : "image",
      url: latest.playbackUrl || latest.originalUrl,
      durationSec: latest.durationSec ? Math.min(30, Math.max(3, Math.round(latest.durationSec))) : 5,
      trimStartSec: 0,
      kenBurnsPreset: "zoom_in",
      caption: "",
      fitMode: "fit",
      originalVolume: 0.8,
      mediaLabel: "none",
    };
    setScenesDraft([...scenes, nextScene]);
  };

  const copyText = async (key: string, val: string) => {
    await navigator.clipboard.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const shareOrDownload = async (url: string, title: string) => {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        // Fallback to download
      }
    }
    window.open(url, "_blank", "noopener,noreferrer");
  };

  if (isLoading || !data) {
    return (
      <div className="py-16 text-center text-sm text-muted-foreground">
        Loading Goonj News Editor...
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-20 lg:pb-4">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
        <div className="min-w-0">
          <h1 className="font-bold text-lg truncate">{headline || "Untitled Project"}</h1>
          <p className="text-xs text-muted-foreground">
            Step {activeStep} of 8 • {templateCode} • {aspectRatio}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={`/editor/${projectId}/timeline`}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/20"
          >
            <Film className="h-3.5 w-3.5" />
            Timeline Editor
          </Link>
          <Link
            href={`/editor/${projectId}/design`}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-secondary px-3 py-1.5 text-xs font-medium text-secondary-foreground hover:bg-secondary/80"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            Canvas Flyer/Thumb
          </Link>
          <Button
            size="sm"
            variant="outline"
            disabled={duplicateMutation.isPending}
            onClick={() => duplicateMutation.mutate()}
          >
            Duplicate
          </Button>
          <Button
            size="sm"
            variant="default"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate(activeStep)}
          >
            <Save className="h-4 w-4" />
            {saveMutation.isPending ? "Saving..." : "Save"}
          </Button>
        </div>
      </div>

      {/* Desktop 3-Panel Layout */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left Panel: Stepper */}
        <Card className="hidden lg:block lg:col-span-3 h-fit">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Workflow Steps</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            {STEPS.map((st) => (
              <button
                key={st.num}
                type="button"
                onClick={() => {
                  setStepOverride(st.num);
                  saveMutation.mutate(st.num);
                }}
                className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-left transition-colors cursor-pointer ${
                  activeStep === st.num
                    ? "bg-primary text-primary-foreground font-semibold"
                    : "hover:bg-muted text-foreground"
                }`}
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-black/15 text-xs">
                  {st.num}
                </span>
                <span>{st.label}</span>
              </button>
            ))}
          </CardContent>
        </Card>

        {/* Center Panel: Live Preview */}
        <Card className="lg:col-span-5 h-fit">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">
              Live Preview ({dims.width} × {dims.height})
            </CardTitle>
          </CardHeader>
          <CardContent className="flex justify-center bg-muted/30 p-3 rounded-b-xl">
            <div className="w-full max-w-[360px] overflow-hidden rounded-xl border border-border shadow">
              <Player
                component={VideoTemplateEngine}
                inputProps={videoProps}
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

        {/* Right Panel: Active Step Controls */}
        <Card className="lg:col-span-4 h-fit">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              {activeStep}. {STEPS[activeStep - 1]?.label}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {activeStep === 1 && (
              <>
                <div className="space-y-1.5">
                  <Label>Headline</Label>
                  <Textarea
                    rows={2}
                    value={headline}
                    onChange={(e) => updateText({ headline: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Ticker Text</Label>
                  <Textarea
                    rows={2}
                    value={tickerText}
                    onChange={(e) => updateText({ tickerText: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1.5">
                    <Label>Location</Label>
                    <Input
                      value={location}
                      onChange={(e) => updateText({ location: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Reporter</Label>
                    <Input
                      value={reporterName}
                      onChange={(e) =>
                        updateText({ reporterName: e.target.value })
                      }
                    />
                  </div>
                </div>
              </>
            )}

            {activeStep === 2 && (
              <div className="space-y-4">
                <MediaUploader items={[]} onChange={addUploadedMedia} />
                <div className="space-y-2">
                  {scenes.map((sc, idx) => (
                    <div
                      key={sc.id}
                      className="rounded-lg border border-border p-3 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">
                          Scene {idx + 1} ({sc.kind})
                        </span>
                        <div className="flex gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => moveScene(idx, -1)}
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => moveScene(idx, 1)}
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() =>
                              setScenesDraft(scenes.filter((_, i) => i !== idx))
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <Label className="text-[11px]">Duration (s)</Label>
                          <Input
                            type="number"
                            min={1}
                            max={120}
                            value={sc.durationSec}
                            onChange={(e) => {
                              const copy = [...scenes];
                              copy[idx] = {
                                ...sc,
                                durationSec: Number(e.target.value) || 5,
                              };
                              setScenesDraft(copy);
                            }}
                          />
                        </div>
                        <div>
                          <Label className="text-[11px]">Fit / Fill</Label>
                          <select
                            className="flex h-10 w-full rounded-lg border border-border bg-card px-2 text-xs"
                            value={sc.fitMode}
                            onChange={(e) => {
                              const copy = [...scenes];
                              copy[idx] = {
                                ...sc,
                                fitMode: e.target.value as "fit" | "fill",
                              };
                              setScenesDraft(copy);
                            }}
                          >
                            <option value="fit">Fit (Blur BG)</option>
                            <option value="fill">Fill (Crop)</option>
                          </select>
                        </div>
                      </div>
                      <Input
                        placeholder="Per-scene caption..."
                        value={sc.caption ?? ""}
                        onChange={(e) => {
                          const copy = [...scenes];
                          copy[idx] = { ...sc, caption: e.target.value };
                          setScenesDraft(copy);
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeStep === 3 && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Video Template (V1–V12)</Label>
                  <select
                    className="flex h-10 w-full rounded-lg border border-border bg-card px-3 text-sm"
                    value={templateCode}
                    onChange={(e) =>
                      updateText({ templateCode: e.target.value })
                    }
                  >
                    {VIDEO_TEMPLATES.map((vt) => (
                      <option key={vt.code} value={vt.code}>
                        {vt.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label>Aspect Ratio</Label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["9:16", "16:9", "1:1"] as AspectRatio[]).map((r) => (
                      <Button
                        key={r}
                        type="button"
                        variant={aspectRatio === r ? "default" : "outline"}
                        onClick={() => updateText({ aspectRatio: r })}
                      >
                        {r}
                      </Button>
                    ))}
                  </div>
                </div>

                {templateCode === "V4" && (
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      placeholder="Speaker Name"
                      value={speakerName}
                      onChange={(e) =>
                        updateText({ speakerName: e.target.value })
                      }
                    />
                    <Input
                      placeholder="Designation"
                      value={speakerRole}
                      onChange={(e) =>
                        updateText({ speakerRole: e.target.value })
                      }
                    />
                  </div>
                )}
              </div>
            )}

            {activeStep === 4 && (
              <AiTextPanel
                projectId={projectId}
                factsText={[
                  headline,
                  String(textData.whatFact ?? ""),
                  String(textData.whereFact ?? ""),
                  String(textData.whenFact ?? ""),
                  String(textData.whoFact ?? ""),
                  String(textData.details ?? ""),
                ]
                  .filter(Boolean)
                  .join("\n")}
                language={data.project.language}
                tone={data.project.tone}
                textData={textData}
                onApply={(patch) => updateText(patch)}
              />
            )}

            {activeStep === 5 && (
              <VoiceStudio
                projectId={projectId}
                scriptText={String(textData.script ?? headline)}
                voiceoverUrl={voiceoverUrl}
                musicUrl={String(textData.musicUrl ?? "")}
                musicVolume={Number(textData.musicVolume ?? 0.18)}
                language={data.project.language}
                onChange={(patch) => updateText(patch)}
              />
            )}

            {activeStep === 6 && (
              <p className="text-xs text-muted-foreground">
                Use the center player to review every scene, Hindi headline, and
                audio sync before export.
              </p>
            )}

            {activeStep === 7 && (
              <SafetyPanel
                projectId={projectId}
                contentText={[
                  headline,
                  String(textData.script ?? ""),
                  String(textData.details ?? ""),
                ]
                  .filter(Boolean)
                  .join("\n")}
                blurBoxes={videoProps.blurBoxes}
                onBlurChange={(boxes) => updateText({ blurBoxes: boxes })}
                onSafetyUpdated={() =>
                  queryClient.invalidateQueries({
                    queryKey: ["editor-project", projectId],
                  })
                }
              />
            )}

            {activeStep === 8 && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="accent"
                    disabled={renderMutation.isPending}
                    onClick={() =>
                      renderMutation.mutate({
                        compositionId: "GoonjVideoProject",
                        kind: "video",
                        ratio: aspectRatio,
                        format: "mp4",
                      })
                    }
                  >
                    <Film className="h-4 w-4" />
                    Render {aspectRatio} MP4
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={renderMutation.isPending}
                    onClick={() =>
                      renderMutation.mutate({
                        compositionId: "GoonjYtThumb",
                        kind: "thumbnail",
                        ratio: "16:9",
                        format: "png",
                      })
                    }
                  >
                    <ImageIcon className="h-4 w-4" />
                    YT Thumbnail
                  </Button>
                </div>

                <Button
                  type="button"
                  variant="default"
                  className="w-full"
                  onClick={async () => {
                    await saveMutation.mutateAsync();
                    await fetch("/api/render/batch", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        projectId,
                        videoProps,
                        flyerProps: {
                          templateCode: "F1",
                          aspectRatio: "1:1",
                          headline,
                          subheadline: String(textData.subheadline ?? ""),
                          location,
                          dateText: new Date().toLocaleDateString("hi-IN"),
                          reporterName,
                          showReporterCredit: true,
                          imageUrl: videoProps.scenes[0]?.url,
                          fitMode: "fit",
                          brand: brandProps,
                        },
                        thumbProps: {
                          headline,
                          badgeText: "बड़ी ख़बर",
                          imageUrl: videoProps.scenes[0]?.url,
                          brand: brandProps,
                        },
                      }),
                    });
                    queryClient.invalidateQueries({
                      queryKey: ["editor-project", projectId],
                    });
                  }}
                >
                  Create All (Videos + Flyers + Thumbnail)
                </Button>

                <div className="space-y-2 border-t border-border pt-3">
                  <p className="text-xs font-semibold">Copy Platform Text</p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => copyText("yt", headline)}
                    >
                      {copiedKey === "yt" ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      YT Title
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        copyText(
                          "ig",
                          String(textData.socialCaption ?? headline)
                        )
                      }
                    >
                      {copiedKey === "ig" ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      IG/FB Caption
                    </Button>
                  </div>
                </div>

                <div className="space-y-2 border-t border-border pt-3">
                  <p className="text-xs font-semibold">Render Jobs</p>
                  {data.renderJobs.map((j) => (
                    <div
                      key={j.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border p-2 text-xs"
                    >
                      <div>
                        <Badge
                          variant={
                            j.status === "done"
                              ? "success"
                              : j.status === "failed"
                                ? "destructive"
                                : "default"
                          }
                        >
                          {j.status.toUpperCase()} {j.progress}%
                        </Badge>
                        <span className="ml-2">{j.aspectRatio}</span>
                      </div>
                      {j.status === "done" && j.export && (
                        <div className="flex gap-1">
                          <Button
                            size="sm"
                            variant="default"
                            onClick={() =>
                              void downloadToDevice(
                                j.export!.downloadUrl,
                                j.export!.fileName
                              )
                            }
                          >
                            <Download className="h-3.5 w-3.5" />
                            Save
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              void shareOrDownload(
                                j.export!.downloadUrl,
                                j.export!.fileName
                              )
                            }
                          >
                            <Share2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                      {(j.status === "queued" || j.status === "rendering") && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            fetch(`/api/render/${j.id}`, {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ action: "cancel" }),
                            }).then(() =>
                              queryClient.invalidateQueries({
                                queryKey: ["editor-project", projectId],
                              })
                            )
                          }
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {j.status === "failed" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            fetch(`/api/render/${j.id}`, {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ action: "retry" }),
                            }).then(() =>
                              queryClient.invalidateQueries({
                                queryKey: ["editor-project", projectId],
                              })
                            )
                          }
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Mobile Bottom Navigation */}
      <div className="fixed bottom-0 left-0 right-0 z-40 flex lg:hidden border-t border-border bg-card p-1.5 gap-1 overflow-x-auto">
        {STEPS.map((st) => (
          <Button
            key={st.num}
            size="sm"
            variant={activeStep === st.num ? "default" : "ghost"}
            className="whitespace-nowrap"
            onClick={() => setStepOverride(st.num)}
          >
            {st.num}. {st.label}
          </Button>
        ))}
      </div>
    </div>
  );
}

"use client";

import { useRef, useState } from "react";
import { Player } from "@remotion/player";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Download,
  Film,
  Image as ImageIcon,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FlyerTemplate } from "@/remotion/flyer/FlyerTemplate";
import { V1BreakingNews } from "@/remotion/video/V1BreakingNews";
import {
  DEFAULT_BRAND_PROPS,
  FLYER_CATALOG,
  getDimensions,
  type AspectRatio,
  type FlyerCode,
} from "@/remotion/types";
import { uploadFileToCloudinary } from "@/lib/upload-client";
import {
  captureElementToDevice,
  downloadToDevice,
} from "@/lib/download-client";

interface RenderJobRow {
  id: string;
  compositionId: string;
  kind: string;
  aspectRatio: string;
  format: string;
  status: "queued" | "rendering" | "uploading" | "done" | "failed" | "cancelled";
  progress: number;
  errorMessage: string | null;
  export: {
    fileName: string;
    downloadUrl: string;
  } | null;
}

export function FlyerStudio() {
  const queryClient = useQueryClient();
  const flyerPreviewRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<"flyer" | "video_v1">("flyer");
  const [templateCode, setTemplateCode] = useState<FlyerCode>("F1");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("1:1");
  const [format, setFormat] = useState<"png" | "jpg">("png");
  const [headline, setHeadline] = useState(
    "जयपुर में भारी बारिश के बाद कई इलाकों में जलभराव, प्रशासन अलर्ट पर"
  );
  const [subheadline, setSubheadline] = useState(
    "निचले इलाकों से लोगों को सुरक्षित स्थानों पर पहुंचाया गया"
  );
  const [pointsText, setPointsText] = useState(
    "मुख्य मार्गों पर यातायात प्रभावित\nराहत और बचाव दल तैनात\nहेल्पलाइन नंबर जारी किए गए"
  );
  const [location, setLocation] = useState("जयपुर");
  const [reporterName, setReporterName] = useState("माई पोर्टल डेस्क");
  const [imageUrl, setImageUrl] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [voiceoverUrl, setVoiceoverUrl] = useState("");
  const [sponsorText, setSponsorText] = useState("");
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [flyerExporting, setFlyerExporting] = useState(false);
  const [flyerSavedMsg, setFlyerSavedMsg] = useState<string | null>(null);
  const [flyerError, setFlyerError] = useState<string | null>(null);

  const dims = getDimensions(aspectRatio);

  const flyerProps = {
    templateCode,
    aspectRatio,
    headline,
    subheadline,
    points: pointsText.split("\n").filter(Boolean),
    location,
    dateText: new Date().toLocaleDateString("hi-IN"),
    reporterName,
    showReporterCredit: true,
    imageUrl: imageUrl || undefined,
    fitMode: "fit" as const,
    mediaLabel: "none" as const,
    sponsorText: sponsorText || undefined,
    brand: DEFAULT_BRAND_PROPS,
  };

  const videoProps = {
    aspectRatio: aspectRatio === "4:5" ? ("9:16" as const) : aspectRatio,
    headline,
    tickerText: `${subheadline} • माई पोर्टल पर सबसे तेज़ और विश्वसनीय ख़बरें`,
    location,
    dateText: new Date().toLocaleDateString("hi-IN"),
    reporterName,
    showReporterCredit: true,
    videoUrl: videoUrl || undefined,
    imageUrl: imageUrl || undefined,
    voiceoverUrl: voiceoverUrl || undefined,
    brand: DEFAULT_BRAND_PROPS,
  };

  const { data: jobsData } = useQuery<{ jobs: RenderJobRow[] }>({
    queryKey: ["render-jobs"],
    queryFn: async () => {
      const res = await fetch("/api/render");
      if (!res.ok) throw new Error("Failed to load render queue");
      return res.json();
    },
    refetchInterval: 4000,
  });

  const handleDownloadFlyerDirect = async () => {
    if (!flyerPreviewRef.current) return;
    setFlyerError(null);
    setFlyerSavedMsg(null);
    setFlyerExporting(true);
    try {
      const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const ratioTag = aspectRatio.replace(":", "x");
      const fileName = `goonj_${dateStr}_${templateCode.toLowerCase()}_${ratioTag}.${format}`;
      await captureElementToDevice(flyerPreviewRef.current, fileName, format);
      setFlyerSavedMsg(`Saved ${fileName} to your device!`);
    } catch (err) {
      setFlyerError(
        err instanceof Error ? err.message : "Could not save flyer image"
      );
    } finally {
      setFlyerExporting(false);
    }
  };

  const renderVideoMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          compositionId: "GoonjVideoV1",
          kind: "video",
          aspectRatio: videoProps.aspectRatio,
          format: "mp4",
          inputProps: videoProps,
        }),
      });
      const rawText = await res.text();
      let parsed: { error?: string } = {};
      try {
        parsed = JSON.parse(rawText);
      } catch {
        throw new Error(
          res.ok
            ? "Unexpected response from video renderer"
            : "Video render requires Vercel Blob & Sandbox tokens configured in Vercel."
        );
      }
      if (!res.ok) {
        throw new Error(parsed.error || "Video render failed");
      }
      return parsed;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["render-jobs"] });
    },
  });

  const jobActionMutation = useMutation({
    mutationFn: async ({
      jobId,
      action,
    }: {
      jobId: string;
      action: "cancel" | "retry";
    }) => {
      await fetch(`/api/render/${jobId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["render-jobs"] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">
          Flyer Studio & Render Pipeline
        </h1>
        <div className="flex gap-2">
          <Button
            variant={mode === "flyer" ? "default" : "outline"}
            onClick={() => setMode("flyer")}
          >
            <ImageIcon className="h-4 w-4" />
            12 Flyers (F1–F12)
          </Button>
          <Button
            variant={mode === "video_v1" ? "default" : "outline"}
            onClick={() => {
              setMode("video_v1");
              if (aspectRatio === "4:5") setAspectRatio("9:16");
            }}
          >
            <Film className="h-4 w-4" />
            V1 Breaking Video
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-base">Template & Content</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {mode === "flyer" && (
              <div className="space-y-1.5">
                <Label>Flyer Template (F1–F12)</Label>
                <select
                  className="flex h-10 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
                  value={templateCode}
                  onChange={(e) => setTemplateCode(e.target.value as FlyerCode)}
                >
                  {FLYER_CATALOG.map((f) => (
                    <option key={f.code} value={f.code}>
                      {f.code} — {f.name} ({f.nameHi})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Aspect Ratio</Label>
                <select
                  className="flex h-10 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                >
                  <option value="1:1">1:1 (Square)</option>
                  {mode === "flyer" && <option value="4:5">4:5 (Portrait)</option>}
                  <option value="9:16">9:16 (Reels/Shorts)</option>
                  {mode === "video_v1" && (
                    <option value="16:9">16:9 (YouTube)</option>
                  )}
                </select>
              </div>

              {mode === "flyer" && (
                <div className="space-y-1.5">
                  <Label>Output Format</Label>
                  <select
                    className="flex h-10 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
                    value={format}
                    onChange={(e) => setFormat(e.target.value as "png" | "jpg")}
                  >
                    <option value="png">PNG Image</option>
                    <option value="jpg">JPG Image</option>
                  </select>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Headline (Hindi / English)</Label>
              <Textarea
                rows={2}
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Subheadline / Ticker</Label>
              <Input
                value={subheadline}
                onChange={(e) => setSubheadline(e.target.value)}
              />
            </div>

            {mode === "flyer" && (
              <div className="space-y-1.5">
                <Label>Bullet Points (for F3 / F7 / F9)</Label>
                <Textarea
                  rows={3}
                  value={pointsText}
                  onChange={(e) => setPointsText(e.target.value)}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Location</Label>
                <Input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Member Credit</Label>
                <Input
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Photo from Device Gallery</Label>
              <div className="flex items-center gap-2">
                <label className="flex-1 flex h-10 items-center gap-2 cursor-pointer rounded-lg border border-dashed border-primary/50 bg-primary/5 px-3 text-xs font-medium hover:bg-primary/10">
                  <Upload className="h-4 w-4 text-primary" />
                  <span>
                    {uploadingSlot === "image"
                      ? `Uploading (${uploadProgress}%)...`
                      : imageUrl
                        ? "Photo Selected ✓ (Tap to change)"
                        : "Choose Photo from Device"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setUploadingSlot("image");
                      setUploadProgress(0);
                      try {
                        const res = await uploadFileToCloudinary({
                          file: f,
                          onProgress: (p) => setUploadProgress(p),
                        });
                        setImageUrl(res.originalUrl);
                      } finally {
                        setUploadingSlot(null);
                      }
                    }}
                  />
                </label>
                {imageUrl && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => setImageUrl("")}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                )}
              </div>
            </div>

            {mode === "video_v1" && (
              <>
                <div className="space-y-1.5">
                  <Label>Video from Device Gallery</Label>
                  <div className="flex items-center gap-2">
                    <label className="flex-1 flex h-10 items-center gap-2 cursor-pointer rounded-lg border border-dashed border-primary/50 bg-primary/5 px-3 text-xs font-medium hover:bg-primary/10">
                      <Upload className="h-4 w-4 text-primary" />
                      <span>
                        {uploadingSlot === "video"
                          ? `Uploading (${uploadProgress}%)...`
                          : videoUrl
                            ? "Video Selected ✓ (Tap to change)"
                            : "Choose Video from Device"}
                      </span>
                      <input
                        type="file"
                        accept="video/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          setUploadingSlot("video");
                          setUploadProgress(0);
                          try {
                            const res = await uploadFileToCloudinary({
                              file: f,
                              onProgress: (p) => setUploadProgress(p),
                            });
                            setVideoUrl(res.playbackUrl || res.originalUrl);
                          } finally {
                            setUploadingSlot(null);
                          }
                        }}
                      />
                    </label>
                    {videoUrl && (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => setVideoUrl("")}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Voiceover Audio from Device</Label>
                  <div className="flex items-center gap-2">
                    <label className="flex-1 flex h-10 items-center gap-2 cursor-pointer rounded-lg border border-dashed border-primary/50 bg-primary/5 px-3 text-xs font-medium hover:bg-primary/10">
                      <Upload className="h-4 w-4 text-primary" />
                      <span>
                        {uploadingSlot === "audio"
                          ? `Uploading (${uploadProgress}%)...`
                          : voiceoverUrl
                            ? "Audio Selected ✓ (Tap to change)"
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
                    {voiceoverUrl && (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => setVoiceoverUrl("")}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                </div>
              </>
            )}

            {mode === "flyer" && (
              <div className="space-y-1.5">
                <Label>Sponsor Strip (Optional — labelled विज्ञापन)</Label>
                <Input
                  placeholder="Sponsor name..."
                  value={sponsorText}
                  onChange={(e) => setSponsorText(e.target.value)}
                />
              </div>
            )}

            {flyerError && (
              <p className="text-xs text-destructive">{flyerError}</p>
            )}
            {flyerSavedMsg && (
              <p className="text-xs text-emerald-600 flex items-center gap-1 font-medium">
                <CheckCircle2 className="h-4 w-4" />
                {flyerSavedMsg}
              </p>
            )}
            {mode === "video_v1" && renderVideoMutation.isError && (
              <p className="text-xs text-destructive">
                {(renderVideoMutation.error as Error).message}
              </p>
            )}

            {mode === "flyer" ? (
              <Button
                type="button"
                variant="accent"
                className="w-full"
                disabled={flyerExporting}
                onClick={() => void handleDownloadFlyerDirect()}
              >
                <Download className="h-4 w-4" />
                {flyerExporting
                  ? "Saving Flyer..."
                  : `Render & Save Flyer (${format.toUpperCase()})`}
              </Button>
            ) : (
              <Button
                type="button"
                variant="accent"
                className="w-full"
                disabled={renderVideoMutation.isPending}
                onClick={() => renderVideoMutation.mutate()}
              >
                <Film className="h-4 w-4" />
                {renderVideoMutation.isPending
                  ? "Starting Video Render..."
                  : "Render & Save MP4 Video"}
              </Button>
            )}
          </CardContent>
        </Card>

        <div className="lg:col-span-7 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Live Preview ({dims.width} × {dims.height})
              </CardTitle>
            </CardHeader>
            <CardContent className="flex justify-center bg-muted/30 p-4 rounded-b-xl">
              <div
                ref={mode === "flyer" ? flyerPreviewRef : undefined}
                className="w-full max-w-[420px] overflow-hidden rounded-xl border border-border shadow"
              >
                {mode === "flyer" ? (
                  <Player
                    component={FlyerTemplate}
                    inputProps={flyerProps}
                    durationInFrames={1}
                    compositionWidth={dims.width}
                    compositionHeight={dims.height}
                    fps={30}
                    style={{ width: "100%" }}
                  />
                ) : (
                  <Player
                    component={V1BreakingNews}
                    inputProps={videoProps}
                    durationInFrames={300}
                    compositionWidth={
                      getDimensions(videoProps.aspectRatio).width
                    }
                    compositionHeight={
                      getDimensions(videoProps.aspectRatio).height
                    }
                    fps={30}
                    controls
                    style={{ width: "100%" }}
                  />
                )}
              </div>
            </CardContent>
          </Card>

          {mode === "video_v1" && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Video Render Queue</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {(jobsData?.jobs ?? []).length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4 text-center">
                    No video render jobs yet.
                  </p>
                ) : (
                  (jobsData?.jobs ?? []).map((job) => (
                    <div
                      key={job.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              job.status === "done"
                                ? "success"
                                : job.status === "failed"
                                  ? "destructive"
                                  : "default"
                            }
                          >
                            {job.status.toUpperCase()} ({job.progress}%)
                          </Badge>
                          <span className="font-semibold">
                            {job.compositionId} • {job.aspectRatio} •{" "}
                            {job.format.toUpperCase()}
                          </span>
                        </div>
                        {job.errorMessage && (
                          <p className="text-destructive mt-1">{job.errorMessage}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {job.status === "done" && job.export && (
                          <Button
                            size="sm"
                            variant="default"
                            onClick={() =>
                              void downloadToDevice(
                                job.export!.downloadUrl,
                                job.export!.fileName
                              )
                            }
                          >
                            <Download className="h-3.5 w-3.5" />
                            Save to Device
                          </Button>
                        )}
                        {(job.status === "queued" || job.status === "rendering") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              jobActionMutation.mutate({
                                jobId: job.id,
                                action: "cancel",
                              })
                            }
                          >
                            <X className="h-3.5 w-3.5" />
                            Cancel
                          </Button>
                        )}
                        {(job.status === "failed" || job.status === "cancelled") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              jobActionMutation.mutate({
                                jobId: job.id,
                                action: "retry",
                              })
                            }
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Retry
                          </Button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

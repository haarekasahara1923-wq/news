"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, Sparkles, Send, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MediaUploader } from "@/components/shared/media-uploader";
import { consumeSharedPayload } from "@/lib/share-target-db";
import { uploadFileToCloudinary } from "@/lib/upload-client";
import type { MediaAttachmentInput } from "@/lib/validation/submission";

interface ReporterOption {
  id: string;
  name: string;
  mobile: string;
  status: string;
  reporterCode: string | null;
}

export function QuickAddForm({ isShared }: { isShared: boolean }) {
  const [reporterId, setReporterId] = useState("");
  const [whatsappText, setWhatsappText] = useState("");
  const [headline, setHeadline] = useState("");
  const [whatFact, setWhatFact] = useState("");
  const [whereFact, setWhereFact] = useState("");
  const [whenFact, setWhenFact] = useState("");
  const [whoFact, setWhoFact] = useState("");
  const [details, setDetails] = useState("");
  const [category, setCategory] = useState("General");
  const [location, setLocation] = useState("");
  const [media, setMedia] = useState<MediaAttachmentInput[]>([]);
  const [shareStatus, setShareStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successId, setSuccessId] = useState<string | null>(null);

  const { data: reportersData } = useQuery<{ reporters: ReporterOption[] }>({
    queryKey: ["admin-reporters"],
    queryFn: async () => {
      const res = await fetch("/api/admin/reporters");
      if (!res.ok) throw new Error("Failed to load reporters");
      return res.json();
    },
  });

  const activeReporters = (reportersData?.reporters ?? []).filter(
    (r) => r.status === "active"
  );

  useEffect(() => {
    if (!isShared) return;
    let active = true;
    (async () => {
      try {
        const shared = await consumeSharedPayload();
        if (!shared || !active) return;
        const combined = [shared.title, shared.text, shared.url]
          .filter(Boolean)
          .join("\n");
        if (combined) {
          setWhatsappText(combined);
        }
        if (shared.files.length > 0) {
          setShareStatus(`Uploading ${shared.files.length} shared file(s)...`);
          const uploaded: MediaAttachmentInput[] = [];
          for (const file of shared.files) {
            const res = await uploadFileToCloudinary({ file });
            uploaded.push({
              kind: res.kind,
              fileName: res.fileName,
              cloudinaryPublicId: res.cloudinaryPublicId,
              r2Key: res.r2Key ?? null,
              mimeType: res.mimeType ?? null,
              originalUrl: res.originalUrl,
              playbackUrl: res.playbackUrl,
              width: res.width,
              height: res.height,
              durationSec: res.durationSec,
              bytes: res.bytes,
            });
          }
          if (active) {
            setMedia((prev) => [...prev, ...uploaded]);
            setShareStatus(`Loaded ${uploaded.length} shared file(s) from WhatsApp.`);
          }
        }
      } catch (err) {
        if (active) {
          setShareStatus(
            err instanceof Error ? err.message : "Failed to load shared files"
          );
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [isShared]);

  const extractMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/ai/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: whatsappText }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "AI Extract failed");
      return json.extracted as {
        headline: string;
        whatFact: string;
        whereFact: string;
        whenFact: string;
        whoFact: string;
        details: string;
        category: string;
        location: string;
      };
    },
    onSuccess: (ext) => {
      setError(null);
      if (ext.headline) setHeadline(ext.headline);
      setWhatFact(ext.whatFact);
      setWhereFact(ext.whereFact);
      setWhenFact(ext.whenFact);
      setWhoFact(ext.whoFact);
      if (ext.details) setDetails(ext.details);
      if (ext.category) setCategory(ext.category);
      setLocation(ext.location);
    },
    onError: (err) => setError((err as Error).message),
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reporterId: reporterId || undefined,
          intakeSource: isShared ? "share_target" : "quick_add",
          headline,
          whatFact,
          whereFact,
          whenFact,
          whoFact,
          details,
          category,
          location,
          consentGiven: true,
          action: "submit",
          media,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Save failed");
      return json;
    },
    onSuccess: (res) => {
      setError(null);
      setSuccessId(res.id);
      setWhatsappText("");
      setHeadline("");
      setWhatFact("");
      setWhereFact("");
      setWhenFact("");
      setWhoFact("");
      setDetails("");
      setLocation("");
      setMedia([]);
    },
    onError: (err) => setError((err as Error).message),
  });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            WhatsApp Quick Add
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Ask members to send media as a <strong>Document</strong> on
            WhatsApp to keep original quality.
          </p>
        </div>
      </div>

      {shareStatus && (
        <div className="rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-primary flex items-center gap-2">
          <Share2 className="h-4 w-4 shrink-0" />
          {shareStatus}
        </div>
      )}

      {successId && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          News item added to News Desk!
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">1. Paste WhatsApp Message & AI Extract</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label>Member (optional — defaults to Admin)</Label>
            <select
              className="flex h-10 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
              value={reporterId}
              onChange={(e) => setReporterId(e.target.value)}
            >
              <option value="">-- Desk / Admin --</option>
              {activeReporters.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.mobile}) — {r.reporterCode}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label>WhatsApp Message Text</Label>
            <Textarea
              rows={4}
              placeholder="Paste forwarded WhatsApp news text here..."
              value={whatsappText}
              onChange={(e) => setWhatsappText(e.target.value)}
            />
          </div>

          <Button
            type="button"
            variant="outline"
            disabled={extractMutation.isPending || whatsappText.trim().length < 5}
            onClick={() => extractMutation.mutate()}
          >
            <Sparkles className="h-4 w-4 text-accent" />
            {extractMutation.isPending ? "Extracting..." : "AI Extract Facts"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">2. Facts & Media</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label>Headline *</Label>
            <Input
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Category</Label>
              <Input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Location</Label>
              <Input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>What</Label>
              <Input
                value={whatFact}
                onChange={(e) => setWhatFact(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Where</Label>
              <Input
                value={whereFact}
                onChange={(e) => setWhereFact(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>When</Label>
              <Input
                value={whenFact}
                onChange={(e) => setWhenFact(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Who</Label>
              <Input
                value={whoFact}
                onChange={(e) => setWhoFact(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Details</Label>
            <Textarea
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
            />
          </div>

          <MediaUploader items={media} onChange={setMedia} />

          <Button
            type="button"
            variant="accent"
            className="w-full"
            disabled={submitMutation.isPending || headline.trim().length < 3}
            onClick={() => submitMutation.mutate()}
          >
            <Send className="h-4 w-4" />
            {submitMutation.isPending ? "Saving..." : "Save to News Desk"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

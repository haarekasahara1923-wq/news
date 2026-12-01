"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertOctagon, CheckCircle2, EyeOff, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import type { BlurBoxKeyframe } from "@/remotion/video/VideoTemplateEngine";

interface SafetyFlag {
  category: string;
  severity: "hard_block" | "advisory";
  explanationHi: string;
  guidelineSlug: string;
}

interface SafetyPanelProps {
  projectId: string;
  contentText: string;
  blurBoxes: BlurBoxKeyframe[];
  onBlurChange: (boxes: BlurBoxKeyframe[]) => void;
  onSafetyUpdated: () => void;
}

export function SafetyPanel({
  projectId,
  contentText,
  blurBoxes,
  onBlurChange,
  onSafetyUpdated,
}: SafetyPanelProps) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const [consent, setConsent] = useState(false);
  const [hardBlockConfirmed, setHardBlockConfirmed] = useState(false);

  const { data } = useQuery<{
    review: {
      aiFlags: SafetyFlag[];
      hasHardBlock: boolean;
      hardBlockResolved: boolean;
      adminConsent: boolean;
      adminOverrideReason: string | null;
    } | null;
  }>({
    queryKey: ["safety-review", projectId],
    queryFn: async () => {
      const res = await fetch(`/api/ai/safety-check?projectId=${projectId}`);
      if (!res.ok) return { review: null };
      return res.json();
    },
  });

  const runCheckMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/ai/safety-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, contentText }),
      });
      if (!res.ok) throw new Error("Safety check failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["safety-review", projectId] });
      onSafetyUpdated();
    },
  });

  const approveMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/ai/safety-check", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          adminOverrideReason: reason,
          adminConsent: consent,
          hardBlockResolved: !review?.hasHardBlock || hardBlockConfirmed,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Approval failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["safety-review", projectId] });
      onSafetyUpdated();
    },
  });

  const review = data?.review;
  const flags = review?.aiFlags ?? [];

  const addBlurBox = () => {
    onBlurChange([
      ...blurBoxes,
      { xPct: 35, yPct: 25, wPct: 25, hPct: 25, startSec: 0, endSec: 5 },
    ]);
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-lg border border-border bg-muted/40 p-2.5 text-[11px] text-muted-foreground">
        AI guidance, not legal advice. Every warning links to{" "}
        <Link href="/admin/guidelines" target="_blank" className="underline text-primary">
          Editorial Guidelines
        </Link>
        .
      </div>

      <Button
        type="button"
        variant="default"
        className="w-full"
        disabled={runCheckMutation.isPending}
        onClick={() => runCheckMutation.mutate()}
      >
        <ShieldAlert className="h-4 w-4" />
        {runCheckMutation.isPending ? "Checking..." : "Run AI Safety Check"}
      </Button>

      {review?.hasHardBlock && (
        <div className="rounded-lg border border-destructive bg-destructive/10 p-3 space-y-2">
          <p className="font-bold text-destructive flex items-center gap-1.5">
            <AlertOctagon className="h-4 w-4" />
            HARD BLOCK ACTIVE
          </p>
          <p>
            यौन अपराध पीड़ित या नाबालिग की पहचान उजागर करने वाली सामग्री एक्सपोर्ट नहीं की जा सकती। पहले पहचान हटाएं या ब्लर करें।
          </p>
          <label className="flex items-center gap-2 cursor-pointer font-medium">
            <input
              type="checkbox"
              checked={hardBlockConfirmed}
              onChange={(e) => setHardBlockConfirmed(e.target.checked)}
            />
            I have removed/blurred all identifying content
          </label>
        </div>
      )}

      {flags.length > 0 && (
        <div className="space-y-2">
          {flags.map((f, idx) => (
            <div
              key={idx}
              className="rounded-lg border border-border bg-card p-2.5 space-y-1"
            >
              <div className="flex items-center justify-between">
                <Badge variant={f.severity === "hard_block" ? "destructive" : "warning"}>
                  {f.category}
                </Badge>
                <Link
                  href={`/admin/guidelines#${f.guidelineSlug}`}
                  target="_blank"
                  className="text-primary underline"
                >
                  Guideline
                </Link>
              </div>
              <p>{f.explanationHi}</p>
            </div>
          ))}
        </div>
      )}

      {/* Manual Keyframed Blur Boxes */}
      <div className="space-y-2 rounded-lg border border-border p-3">
        <div className="flex items-center justify-between">
          <Label className="flex items-center gap-1.5">
            <EyeOff className="h-3.5 w-3.5 text-primary" />
            Blur Boxes (Faces / Plates / Address)
          </Label>
          <Button size="sm" variant="outline" onClick={addBlurBox}>
            <Plus className="h-3.5 w-3.5" />
            Add Blur
          </Button>
        </div>
        <p className="text-[11px] text-amber-600 dark:text-amber-400">
          Warning: Moving subjects require checking in full preview.
        </p>

        {blurBoxes.map((b, idx) => (
          <div
            key={idx}
            className="grid grid-cols-3 gap-1.5 rounded border border-border p-2"
          >
            <div>
              <span className="text-[10px]">X%</span>
              <Input
                type="number"
                value={b.xPct}
                onChange={(e) => {
                  const copy = [...blurBoxes];
                  copy[idx] = { ...b, xPct: Number(e.target.value) };
                  onBlurChange(copy);
                }}
              />
            </div>
            <div>
              <span className="text-[10px]">Y%</span>
              <Input
                type="number"
                value={b.yPct}
                onChange={(e) => {
                  const copy = [...blurBoxes];
                  copy[idx] = { ...b, yPct: Number(e.target.value) };
                  onBlurChange(copy);
                }}
              />
            </div>
            <div className="flex items-end gap-1">
              <div className="flex-1">
                <span className="text-[10px]">W%</span>
                <Input
                  type="number"
                  value={b.wPct}
                  onChange={(e) => {
                    const copy = [...blurBoxes];
                    copy[idx] = { ...b, wPct: Number(e.target.value) };
                    onBlurChange(copy);
                  }}
                />
              </div>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => onBlurChange(blurBoxes.filter((_, i) => i !== idx))}
              >
                <Trash2 className="h-3.5 w-3.5 text-destructive" />
              </Button>
            </div>
            <div>
              <span className="text-[10px]">H%</span>
              <Input
                type="number"
                value={b.hPct}
                onChange={(e) => {
                  const copy = [...blurBoxes];
                  copy[idx] = { ...b, hPct: Number(e.target.value) };
                  onBlurChange(copy);
                }}
              />
            </div>
            <div>
              <span className="text-[10px]">Start(s)</span>
              <Input
                type="number"
                value={b.startSec}
                onChange={(e) => {
                  const copy = [...blurBoxes];
                  copy[idx] = { ...b, startSec: Number(e.target.value) };
                  onBlurChange(copy);
                }}
              />
            </div>
            <div>
              <span className="text-[10px]">End(s)</span>
              <Input
                type="number"
                value={b.endSec}
                onChange={(e) => {
                  const copy = [...blurBoxes];
                  copy[idx] = { ...b, endSec: Number(e.target.value) };
                  onBlurChange(copy);
                }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Admin Approval */}
      <div className="space-y-2 border-t border-border pt-3">
        <Textarea
          rows={2}
          placeholder="Admin review / override reason..."
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
          />
          I approve this content for broadcast export.
        </label>
        {approveMutation.isError && (
          <p className="text-destructive">{(approveMutation.error as Error).message}</p>
        )}
        <Button
          type="button"
          variant="accent"
          className="w-full"
          disabled={approveMutation.isPending}
          onClick={() => approveMutation.mutate()}
        >
          <CheckCircle2 className="h-4 w-4" />
          Approve Safety Check
        </Button>
      </div>
    </div>
  );
}

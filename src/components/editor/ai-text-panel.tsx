"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Lock, Sparkles, Unlock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

interface AiTextPanelProps {
  projectId: string;
  factsText: string;
  language: "hi" | "hinglish" | "en";
  tone: "serious" | "neutral" | "energetic";
  textData: Record<string, unknown>;
  onApply: (patch: Record<string, unknown>, lang: "hi" | "hinglish" | "en", tone: "serious" | "neutral" | "energetic") => void;
}

export function AiTextPanel({
  projectId,
  factsText,
  language,
  tone,
  textData,
  onApply,
}: AiTextPanelProps) {
  const [lang, setLang] = useState<"hi" | "hinglish" | "en">(language);
  const [selectedTone, setSelectedTone] = useState<"serious" | "neutral" | "energetic">(tone);
  const [lengthMode, setLengthMode] = useState<"shorter" | "normal" | "longer">("normal");
  const [lockedFields, setLockedFields] = useState<string[]>([]);
  const [missingFacts, setMissingFacts] = useState<string[]>([]);
  const [factsVerified, setFactsVerified] = useState(false);

  const toggleLock = (field: string) => {
    setLockedFields((prev) =>
      prev.includes(field) ? prev.filter((f) => f !== field) : [...prev, field]
    );
  };

  const generateMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/ai/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          factsText,
          language: lang,
          tone: selectedTone,
          lengthMode,
          lockedFields,
          currentValues: textData,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "AI generation failed");
      return json.generated as Record<string, unknown>;
    },
    onSuccess: (gen) => {
      const headlines = Array.isArray(gen.headlines) ? (gen.headlines as string[]) : [];
      const tickers = Array.isArray(gen.tickerLines) ? (gen.tickerLines as string[]) : [];
      setMissingFacts(
        Array.isArray(gen.missingFacts) ? (gen.missingFacts as string[]) : []
      );
      setFactsVerified(false);
      onApply(
        {
          ...(lockedFields.includes("headline")
            ? {}
            : { headline: headlines[0] ?? textData.headline }),
          ...(lockedFields.includes("tickerText")
            ? {}
            : { tickerText: tickers.join(" • ") || textData.tickerText }),
          ...(lockedFields.includes("script")
            ? {}
            : { script: gen.script60s ?? gen.script30s ?? "" }),
          ...(lockedFields.includes("youtubeDesc")
            ? {}
            : { youtubeDesc: gen.youtubeDescription ?? "" }),
          ...(lockedFields.includes("socialCaption")
            ? {}
            : { socialCaption: gen.instagramCaption ?? gen.facebookCaption ?? "" }),
          aiPackage: gen,
        },
        lang,
        selectedTone
      );
    },
  });

  const verifyFactsMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/ai/fact-check", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, action: "verify" }),
      });
      if (!res.ok) throw new Error("Verify failed");
    },
    onSuccess: () => setFactsVerified(true),
  });

  return (
    <div className="space-y-3 text-xs">
      <div className="grid grid-cols-3 gap-2">
        <select
          className="h-9 rounded-lg border border-border bg-card px-2"
          value={lang}
          onChange={(e) => setLang(e.target.value as "hi" | "hinglish" | "en")}
        >
          <option value="hi">Hindi (Devanagari)</option>
          <option value="hinglish">Hinglish</option>
          <option value="en">English</option>
        </select>
        <select
          className="h-9 rounded-lg border border-border bg-card px-2"
          value={selectedTone}
          onChange={(e) =>
            setSelectedTone(e.target.value as "serious" | "neutral" | "energetic")
          }
        >
          <option value="serious">Serious</option>
          <option value="neutral">Neutral</option>
          <option value="energetic">Energetic</option>
        </select>
        <select
          className="h-9 rounded-lg border border-border bg-card px-2"
          value={lengthMode}
          onChange={(e) =>
            setLengthMode(e.target.value as "shorter" | "normal" | "longer")
          }
        >
          <option value="shorter">Shorter</option>
          <option value="normal">Normal</option>
          <option value="longer">Longer</option>
        </select>
      </div>

      <Button
        type="button"
        variant="accent"
        className="w-full"
        disabled={generateMutation.isPending}
        onClick={() => generateMutation.mutate()}
      >
        <Sparkles className="h-4 w-4" />
        {generateMutation.isPending ? "Generating..." : "Generate Fact-Safe News Package"}
      </Button>

      <div className="grid grid-cols-3 gap-1.5">
        {(["summarize", "shorten", "expand"] as const).map((m) => (
          <Button
            key={m}
            type="button"
            size="sm"
            variant="outline"
            onClick={async () => {
              const res = await fetch("/api/ai/alter", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  mode: m,
                  text: String(textData.script || factsText),
                  language: lang,
                  tone: selectedTone,
                }),
              });
              const json = await res.json();
              if (res.ok && json.result) {
                onApply(
                  {
                    ...(lockedFields.includes("script")
                      ? {}
                      : { script: json.result.alteredText || json.result.summary }),
                  },
                  lang,
                  selectedTone
                );
              }
            }}
          >
            {m.charAt(0).toUpperCase() + m.slice(1)}
          </Button>
        ))}
      </div>

      {generateMutation.isError && (
        <p className="text-destructive">{(generateMutation.error as Error).message}</p>
      )}

      {missingFacts.length > 0 && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 space-y-1">
          <p className="font-semibold flex items-center gap-1 text-amber-700 dark:text-amber-400">
            <AlertTriangle className="h-3.5 w-3.5" />
            Missing Facts (Not Invented):
          </p>
          <ul className="list-disc pl-4 space-y-0.5">
            {missingFacts.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
      )}

      {(
        [
          { key: "script", label: "Anchor Script (for Teleprompter)" },
          { key: "youtubeDesc", label: "YouTube Description" },
          { key: "socialCaption", label: "Instagram / Facebook Caption" },
        ] as const
      ).map(({ key, label }) => {
        const locked = lockedFields.includes(key);
        return (
          <div key={key} className="space-y-1">
            <div className="flex items-center justify-between">
              <Label className="text-xs">{label}</Label>
              <button
                type="button"
                onClick={() => toggleLock(key)}
                className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {locked ? <Lock className="h-3 w-3 text-accent" /> : <Unlock className="h-3 w-3" />}
                {locked ? "Locked" : "Lock"}
              </button>
            </div>
            <Textarea
              rows={key === "script" ? 4 : 2}
              value={String(textData[key] ?? "")}
              onChange={(e) => {
                setFactsVerified(false);
                onApply({ [key]: e.target.value }, lang, selectedTone);
              }}
            />
          </div>
        );
      })}

      <div className="flex items-center justify-between pt-2 border-t border-border">
        {factsVerified ? (
          <Badge variant="success" className="gap-1">
            <CheckCircle2 className="h-3 w-3" />
            Facts Verified
          </Badge>
        ) : (
          <Badge variant="warning">Fact Check Unverified</Badge>
        )}
        <Button
          size="sm"
          variant="outline"
          disabled={verifyFactsMutation.isPending}
          onClick={() => verifyFactsMutation.mutate()}
        >
          Verify Fact Checklist
        </Button>
      </div>
    </div>
  );
}

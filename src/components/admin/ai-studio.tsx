"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Check,
  Clapperboard,
  Copy,
  FileText,
  Image as ImageIcon,
  Languages,
  Maximize2,
  Minimize2,
  Sparkles,
  Wand2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface SubmissionOption {
  id: string;
  headline: string;
  whatFact?: string | null;
  whereFact?: string | null;
  whenFact?: string | null;
  whoFact?: string | null;
  details?: string | null;
}

interface AlterResult {
  headline: string;
  summary: string;
  alteredText: string;
  bulletPoints: string[];
  missingFacts: string[];
}

export function AiStudio() {
  const router = useRouter();
  const [selectedSubId, setSelectedSubId] = useState("");
  const [sourceText, setSourceText] = useState("");
  const [language, setLanguage] = useState<"hi" | "hinglish" | "en">("hi");
  const [tone, setTone] = useState<"serious" | "neutral" | "energetic">("serious");
  const [result, setResult] = useState<AlterResult | null>(null);
  const [copied, setCopied] = useState(false);

  const { data: subsData, isLoading: subsLoading } = useQuery<{
    submissions: SubmissionOption[];
  }>({
    queryKey: ["ai-studio-submissions"],
    queryFn: async () => {
      const res = await fetch("/api/submissions");
      if (!res.ok) return { submissions: [] };
      return res.json();
    },
  });

  const submissions = subsData?.submissions ?? [];

  const alterMutation = useMutation({
    mutationFn: async (
      mode: "summarize" | "shorten" | "expand" | "rewrite" | "translate"
    ) => {
      const res = await fetch("/api/ai/alter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, text: sourceText, language, tone }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "AI failed");
      return json.result as AlterResult;
    },
    onSuccess: (res) => setResult(res),
  });

  const createProjectMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          submissionId: selectedSubId || undefined,
          title:
            result?.headline ||
            sourceText.split("\n")[0]?.slice(0, 80) ||
            "AI News Project",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to create project");
      const pid = json.project.id as string;
      await fetch(`/api/projects/${pid}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          textData: {
            templateCode: "V1",
            aspectRatio: "9:16",
            headline: result?.headline || sourceText.split("\n")[0] || "",
            script: result?.alteredText || result?.summary || sourceText,
            tickerText: (result?.bulletPoints ?? []).join(" • "),
          },
        }),
      });
      return pid;
    },
    onSuccess: (pid) => router.push(`/editor/${pid}`),
  });

  const handleSelectSubmission = (id: string) => {
    setSelectedSubId(id);
    if (!id) return;
    const s = submissions.find((x) => x.id === id);
    if (!s) return;
    setSourceText(
      [s.headline, s.whatFact, s.whereFact, s.whenFact, s.whoFact, s.details]
        .filter(Boolean)
        .join("\n")
    );
  };

  const outputToCopy = result
    ? `${result.headline}\n\n${result.alteredText || result.summary}`
    : sourceText;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Sparkles className="h-6 w-6 text-accent" />
          AI Content, Alteration & Summarization Studio
        </h1>
        <p className="text-xs text-muted-foreground mt-1">
          Summarize, rewrite, shorten, expand, or translate news using only supplied facts.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="text-base">1. News Input & AI Controls</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="space-y-1">
              <Label>Load from News Desk (optional)</Label>
              <select
                className="flex h-10 w-full rounded-lg border border-border bg-card px-3 text-sm"
                value={selectedSubId}
                onChange={(e) => handleSelectSubmission(e.target.value)}
              >
                <option value="">
                  {subsLoading
                    ? "Loading submissions..."
                    : submissions.length === 0
                      ? "-- No submissions in News Desk yet --"
                      : `-- Select a submission (${submissions.length}) --`}
                </option>
                {submissions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.headline}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label>News Text / Draft / Report *</Label>
              <Textarea
                rows={7}
                placeholder="Paste reporter text, WhatsApp note, or draft script here..."
                value={sourceText}
                onChange={(e) => setSourceText(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Target Language</Label>
                <select
                  className="flex h-10 w-full rounded-lg border border-border bg-card px-2 text-sm"
                  value={language}
                  onChange={(e) =>
                    setLanguage(e.target.value as "hi" | "hinglish" | "en")
                  }
                >
                  <option value="hi">Hindi (Devanagari)</option>
                  <option value="hinglish">Hinglish</option>
                  <option value="en">English</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label>Tone</Label>
                <select
                  className="flex h-10 w-full rounded-lg border border-border bg-card px-2 text-sm"
                  value={tone}
                  onChange={(e) =>
                    setTone(e.target.value as "serious" | "neutral" | "energetic")
                  }
                >
                  <option value="serious">Serious</option>
                  <option value="neutral">Neutral</option>
                  <option value="energetic">Energetic</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
              <Button
                variant="default"
                disabled={alterMutation.isPending || sourceText.trim().length < 5}
                onClick={() => alterMutation.mutate("summarize")}
              >
                <FileText className="h-4 w-4" />
                Summarize
              </Button>
              <Button
                variant="accent"
                disabled={alterMutation.isPending || sourceText.trim().length < 5}
                onClick={() => alterMutation.mutate("rewrite")}
              >
                <Wand2 className="h-4 w-4" />
                Rewrite / Alter
              </Button>
              <Button
                variant="outline"
                disabled={alterMutation.isPending || sourceText.trim().length < 5}
                onClick={() => alterMutation.mutate("shorten")}
              >
                <Minimize2 className="h-4 w-4" />
                Shorten
              </Button>
              <Button
                variant="outline"
                disabled={alterMutation.isPending || sourceText.trim().length < 5}
                onClick={() => alterMutation.mutate("expand")}
              >
                <Maximize2 className="h-4 w-4" />
                Expand
              </Button>
              <Button
                variant="outline"
                disabled={alterMutation.isPending || sourceText.trim().length < 5}
                onClick={() => alterMutation.mutate("translate")}
              >
                <Languages className="h-4 w-4" />
                Translate
              </Button>
            </div>

            {alterMutation.isError && (
              <p className="text-xs text-destructive">
                {(alterMutation.error as Error).message}
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-6 flex flex-col justify-between">
          <div>
            <CardHeader>
              <CardTitle className="text-base flex items-center justify-between">
                <span>2. AI Output (Fact-Safe)</span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!outputToCopy.trim()}
                  onClick={async () => {
                    await navigator.clipboard.writeText(outputToCopy);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? "Copied" : "Copy Output"}
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              {alterMutation.isPending ? (
                <p className="py-12 text-center text-muted-foreground">
                  Generating AI output...
                </p>
              ) : !result ? (
                <p className="py-10 text-center text-muted-foreground">
                  Paste text (or select a News Desk item) on the left and click
                  Summarize, Rewrite, Shorten, Expand, or Translate.
                </p>
              ) : (
                <>
                  <div>
                    <Badge variant="default" className="mb-1">
                      Headline
                    </Badge>
                    <p className="font-bold text-base">{result.headline}</p>
                  </div>

                  <div>
                    <Badge variant="accent" className="mb-1">
                      Summary
                    </Badge>
                    <p className="text-muted-foreground">{result.summary}</p>
                  </div>

                  <div>
                    <Badge variant="muted" className="mb-1">
                      Altered / Broadcast Text
                    </Badge>
                    <Textarea
                      rows={5}
                      value={result.alteredText}
                      onChange={(e) =>
                        setResult({ ...result, alteredText: e.target.value })
                      }
                    />
                  </div>

                  {result.bulletPoints.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold mb-1">Key Points:</p>
                      <ul className="list-disc pl-4 text-xs space-y-1">
                        {result.bulletPoints.map((pt, i) => (
                          <li key={i}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </div>

          <div className="p-5 pt-0 flex flex-col sm:flex-row gap-2">
            <Button
              variant="default"
              className="flex-1"
              disabled={
                createProjectMutation.isPending ||
                (!result && sourceText.trim().length < 3)
              }
              onClick={() => createProjectMutation.mutate()}
            >
              <Clapperboard className="h-4 w-4" />
              {createProjectMutation.isPending
                ? "Opening Editor..."
                : "Open in Video Editor"}
            </Button>
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => router.push("/admin/flyer-studio")}
            >
              <ImageIcon className="h-4 w-4" />
              Open Flyer Studio
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Edit3, PlusCircle, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MediaUploader } from "@/components/shared/media-uploader";
import type { MediaAttachmentInput } from "@/lib/validation/submission";

interface SubmissionItem {
  id: string;
  headline: string;
  whatFact: string;
  whereFact: string;
  whenFact: string;
  whoFact: string;
  details: string;
  sourceInfo: string;
  category: string;
  location: string;
  consentGiven: boolean;
  status:
    | "draft"
    | "submitted"
    | "under_review"
    | "needs_changes"
    | "approved"
    | "published"
    | "rejected";
  adminNote: string | null;
  createdAt: string;
  media: MediaAttachmentInput[];
}

const STATUS_VARIANT: Record<
  SubmissionItem["status"],
  "muted" | "default" | "warning" | "success" | "destructive" | "accent"
> = {
  draft: "muted",
  submitted: "default",
  under_review: "accent",
  needs_changes: "warning",
  approved: "success",
  published: "success",
  rejected: "destructive",
};

const CATEGORIES = [
  "Breaking",
  "Local",
  "Crime",
  "Politics",
  "Education",
  "Weather",
  "Sports",
  "Culture",
  "General",
];

const EMPTY_FORM = {
  id: undefined as string | undefined,
  headline: "",
  whatFact: "",
  whereFact: "",
  whenFact: "",
  whoFact: "",
  details: "",
  sourceInfo: "",
  category: "General",
  location: "",
  consentGiven: false,
  media: [] as MediaAttachmentInput[],
};

export function ReporterPortal() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(EMPTY_FORM);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading } = useQuery<{ submissions: SubmissionItem[] }>({
    queryKey: ["reporter-submissions"],
    queryFn: async () => {
      const res = await fetch("/api/submissions");
      if (!res.ok) throw new Error("Failed to load submissions");
      return res.json();
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (action: "draft" | "submit") => {
      const res = await fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, action }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to save");
      return json;
    },
    onSuccess: (_, action) => {
      setError(null);
      setMessage(
        action === "submit"
          ? "News submitted to Goonj News Desk."
          : "Draft saved."
      );
      setForm(EMPTY_FORM);
      queryClient.invalidateQueries({ queryKey: ["reporter-submissions"] });
    },
    onError: (err) => {
      setMessage(null);
      setError((err as Error).message);
    },
  });

  const loadIntoForm = (sub: SubmissionItem) => {
    setForm({
      id: sub.id,
      headline: sub.headline,
      whatFact: sub.whatFact ?? "",
      whereFact: sub.whereFact ?? "",
      whenFact: sub.whenFact ?? "",
      whoFact: sub.whoFact ?? "",
      details: sub.details ?? "",
      sourceInfo: sub.sourceInfo ?? "",
      category: sub.category ?? "General",
      location: sub.location ?? "",
      consentGiven: sub.consentGiven,
      media: sub.media ?? [],
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="space-y-8">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span className="flex items-center gap-2">
              <PlusCircle className="h-5 w-5 text-primary" />
              {form.id ? "Edit News Submission" : "Submit News Report"}
            </span>
            {form.id && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setForm(EMPTY_FORM)}
              >
                New Report
              </Button>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}
          {message && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" />
              {message}
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Headline / शीर्षक *</Label>
            <Input
              placeholder="Short factual headline..."
              value={form.headline}
              onChange={(e) => setForm({ ...form, headline: e.target.value })}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Category</Label>
              <select
                className="flex h-10 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Location / स्थान</Label>
              <Input
                placeholder="City / Tehsil / Ward"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>What happened? / क्या हुआ?</Label>
              <Input
                value={form.whatFact}
                onChange={(e) => setForm({ ...form, whatFact: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Where? / कहाँ?</Label>
              <Input
                value={form.whereFact}
                onChange={(e) => setForm({ ...form, whereFact: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>When? / कब?</Label>
              <Input
                value={form.whenFact}
                onChange={(e) => setForm({ ...form, whenFact: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Who is involved? / कौन शामिल?</Label>
              <Input
                value={form.whoFact}
                onChange={(e) => setForm({ ...form, whoFact: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Full Details / पूरा विवरण</Label>
            <Textarea
              rows={4}
              value={form.details}
              onChange={(e) => setForm({ ...form, details: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Source / स्रोत (Police, Official, Eyewitness, Document)</Label>
            <Input
              value={form.sourceInfo}
              onChange={(e) => setForm({ ...form, sourceInfo: e.target.value })}
            />
          </div>

          <MediaUploader
            items={form.media}
            submissionId={form.id}
            onChange={(media) => setForm({ ...form, media })}
          />

          <label className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/40 p-3 text-xs cursor-pointer">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 accent-primary"
              checked={form.consentGiven}
              onChange={(e) =>
                setForm({ ...form, consentGiven: e.target.checked })
              }
            />
            <span>
              I have the right to share this media and the facts are true to my
              knowledge. (मैं पुष्टि करता/करती हूँ कि मेरे पास यह सामग्री साझा करने का
              अधिकार है और तथ्य मेरी जानकारी के अनुसार सत्य हैं।)
            </span>
          </label>

          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={saveMutation.isPending}
              onClick={() => saveMutation.mutate("draft")}
            >
              Save Draft
            </Button>
            <Button
              type="button"
              variant="accent"
              disabled={saveMutation.isPending}
              onClick={() => saveMutation.mutate("submit")}
            >
              <Send className="h-4 w-4" />
              Submit to News Desk
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold">My Submissions</h2>
        {isLoading ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              Loading your submissions...
            </CardContent>
          </Card>
        ) : (data?.submissions ?? []).length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              No submissions yet. Create your first news report above.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3">
            {(data?.submissions ?? []).map((sub) => (
              <Card key={sub.id}>
                <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant={STATUS_VARIANT[sub.status]}>
                        {sub.status.replace("_", " ").toUpperCase()}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {sub.category} • {sub.location || "—"} •{" "}
                        {sub.media?.length ?? 0} files
                      </span>
                    </div>
                    <p className="font-semibold truncate">{sub.headline}</p>
                    {sub.adminNote && (
                      <p className="text-xs text-amber-600 dark:text-amber-400">
                        Admin Note: {sub.adminNote}
                      </p>
                    )}
                  </div>

                  {(sub.status === "draft" || sub.status === "needs_changes") && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => loadIntoForm(sub)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

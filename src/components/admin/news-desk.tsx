"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Clapperboard,
  Download,
  ExternalLink,
  MessageSquareWarning,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { downloadToDevice } from "@/lib/download-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface DeskSubmission {
  id: string;
  headline: string;
  intakeSource: "portal" | "quick_add" | "share_target";
  whatFact: string;
  whereFact: string;
  whenFact: string;
  whoFact: string;
  details: string;
  category: string;
  location: string;
  status:
    | "draft"
    | "submitted"
    | "under_review"
    | "needs_changes"
    | "approved"
    | "published"
    | "rejected";
  adminNote: string | null;
  reporterName: string | null;
  reporterMobile: string | null;
  reporterCode: string | null;
  createdAt: string;
  media: Array<{
    id: string;
    kind: string;
    fileName: string;
    originalUrl: string;
    playbackUrl: string | null;
  }>;
}

const STATUS_VARIANT: Record<
  DeskSubmission["status"],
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

export function NewsDesk() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [publishLinks, setPublishLinks] = useState<
    Record<string, { youtube: string; instagram: string; facebook: string }>
  >({});
  const [aiSummaries, setAiSummaries] = useState<
    Record<string, { headline: string; summary: string; alteredText: string }>
  >({});

  const aiAlterMutation = useMutation({
    mutationFn: async (sub: DeskSubmission) => {
      const text = [
        sub.headline,
        sub.whatFact,
        sub.whereFact,
        sub.whenFact,
        sub.whoFact,
        sub.details,
      ]
        .filter(Boolean)
        .join("\n");
      const res = await fetch("/api/ai/alter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "summarize", text, language: "hi", tone: "serious" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "AI Summarize failed");
      return { id: sub.id, result: json.result };
    },
    onSuccess: ({ id, result }) => {
      setAiSummaries((prev) => ({ ...prev, [id]: result }));
    },
  });

  const { data, isLoading } = useQuery<{ submissions: DeskSubmission[] }>({
    queryKey: ["admin-submissions"],
    queryFn: async () => {
      const res = await fetch("/api/submissions");
      if (!res.ok) throw new Error("Failed to load news desk");
      return res.json();
    },
  });

  const reviewMutation = useMutation({
    mutationFn: async (payload: {
      submissionId: string;
      status: "under_review" | "needs_changes" | "approved" | "published" | "rejected";
      adminNote?: string;
      publishedLinks?: { youtube?: string; instagram?: string; facebook?: string };
    }) => {
      const res = await fetch("/api/submissions/review", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Review failed");
      return json;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-submissions"] });
    },
  });

  const openInEditorMutation = useMutation({
    mutationFn: async (submissionId: string) => {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submissionId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to open editor");
      return json.project.id as string;
    },
    onSuccess: (projectId) => {
      router.push(`/editor/${projectId}`);
    },
  });

  const items = (data?.submissions ?? []).filter((s) => {
    const matchStatus = statusFilter === "all" || s.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      s.headline.toLowerCase().includes(q) ||
      (s.reporterName ?? "").toLowerCase().includes(q) ||
      (s.location ?? "").toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">News Desk</h1>
        <Link href="/admin/quick-add">
          <Button variant="accent">
            <Plus className="h-4 w-4" />
            WhatsApp Quick Add
          </Button>
        </Link>
      </div>

      <div className="flex flex-col md:flex-row gap-3 justify-between">
        <div className="flex flex-wrap gap-1.5">
          {[
            "all",
            "submitted",
            "under_review",
            "needs_changes",
            "approved",
            "published",
            "rejected",
          ].map((st) => (
            <Button
              key={st}
              size="sm"
              variant={statusFilter === st ? "default" : "outline"}
              onClick={() => setStatusFilter(st)}
            >
              {st.replace("_", " ").toUpperCase()}
            </Button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search headline, member, city..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {isLoading ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Loading submissions...
          </CardContent>
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No news submissions found.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {items.map((sub) => (
            <Card key={sub.id}>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <Badge variant={STATUS_VARIANT[sub.status]}>
                        {sub.status.replace("_", " ").toUpperCase()}
                      </Badge>
                      <Badge variant="muted">{sub.intakeSource}</Badge>
                      <span className="text-xs text-muted-foreground">
                        {sub.category} • {sub.location || "—"}
                      </span>
                    </div>
                    <CardTitle className="text-lg">{sub.headline}</CardTitle>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Member: {sub.reporterName ?? "Desk"} ({sub.reporterCode ?? "—"})
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={aiAlterMutation.isPending}
                      onClick={() => aiAlterMutation.mutate(sub)}
                    >
                      <Sparkles className="h-3.5 w-3.5 text-accent" />
                      AI Summarize
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={openInEditorMutation.isPending}
                      onClick={() => openInEditorMutation.mutate(sub.id)}
                    >
                      <Clapperboard className="h-3.5 w-3.5 text-primary" />
                      Open in Editor
                    </Button>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4 text-sm">
                <div className="grid gap-2 sm:grid-cols-2 text-xs bg-muted/40 rounded-lg p-3">
                  <p>
                    <strong>What:</strong> {sub.whatFact || "—"}
                  </p>
                  <p>
                    <strong>Where:</strong> {sub.whereFact || "—"}
                  </p>
                  <p>
                    <strong>When:</strong> {sub.whenFact || "—"}
                  </p>
                  <p>
                    <strong>Who:</strong> {sub.whoFact || "—"}
                  </p>
                </div>

                {sub.details && (
                  <p className="text-xs text-muted-foreground whitespace-pre-line">
                    {sub.details}
                  </p>
                )}

                {aiSummaries[sub.id] && (
                  <div className="rounded-lg border border-accent/40 bg-accent/5 p-3 text-xs space-y-1">
                    <p className="font-bold text-accent">AI Summary & Headline:</p>
                    <p className="font-semibold">{aiSummaries[sub.id].headline}</p>
                    <p className="text-muted-foreground">{aiSummaries[sub.id].summary}</p>
                  </div>
                )}

                {sub.media?.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                      {sub.media.map((m) => (
                        <div
                          key={m.id}
                          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-xs"
                        >
                          <a
                            href={m.playbackUrl || m.originalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 hover:underline"
                          >
                            <ExternalLink className="h-3 w-3 text-primary" />
                            {m.kind.toUpperCase()}: {m.fileName}
                          </a>
                          <button
                            type="button"
                            onClick={() =>
                              void downloadToDevice(
                                m.playbackUrl || m.originalUrl,
                                m.fileName
                              )
                            }
                            title="Download to Device"
                            className="ml-1 text-primary hover:text-accent cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                    {sub.media.some((m) => m.kind === "video") && (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {sub.media
                          .filter((m) => m.kind === "video")
                          .map((m) => (
                            <video
                              key={`preview-${m.id}`}
                              src={m.playbackUrl || m.originalUrl}
                              controls
                              preload="metadata"
                              playsInline
                              className="w-full max-h-48 rounded-md bg-black"
                            />
                          ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid gap-2 sm:grid-cols-2 pt-2 border-t border-border">
                  <Input
                    placeholder="Admin review note (required for Request Changes)..."
                    value={notes[sub.id] ?? sub.adminNote ?? ""}
                    onChange={(e) =>
                      setNotes({ ...notes, [sub.id]: e.target.value })
                    }
                  />
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={reviewMutation.isPending}
                      onClick={() =>
                        reviewMutation.mutate({
                          submissionId: sub.id,
                          status: "under_review",
                          adminNote: notes[sub.id],
                        })
                      }
                    >
                      Under Review
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={reviewMutation.isPending}
                      onClick={() =>
                        reviewMutation.mutate({
                          submissionId: sub.id,
                          status: "needs_changes",
                          adminNote: notes[sub.id] || "Please update details",
                        })
                      }
                    >
                      <MessageSquareWarning className="h-3.5 w-3.5 text-amber-500" />
                      Needs Changes
                    </Button>
                    <Button
                      size="sm"
                      variant="default"
                      disabled={reviewMutation.isPending}
                      onClick={() =>
                        reviewMutation.mutate({
                          submissionId: sub.id,
                          status: "approved",
                          adminNote: notes[sub.id],
                        })
                      }
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={reviewMutation.isPending}
                      onClick={() =>
                        reviewMutation.mutate({
                          submissionId: sub.id,
                          status: "rejected",
                          adminNote: notes[sub.id],
                        })
                      }
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </Button>
                  </div>
                </div>

                {sub.status === "approved" && (
                  <div className="grid gap-2 sm:grid-cols-4 pt-2 border-t border-border">
                    <Input
                      placeholder="YouTube URL"
                      value={publishLinks[sub.id]?.youtube ?? ""}
                      onChange={(e) =>
                        setPublishLinks({
                          ...publishLinks,
                          [sub.id]: {
                            youtube: e.target.value,
                            instagram: publishLinks[sub.id]?.instagram ?? "",
                            facebook: publishLinks[sub.id]?.facebook ?? "",
                          },
                        })
                      }
                    />
                    <Input
                      placeholder="Instagram URL"
                      value={publishLinks[sub.id]?.instagram ?? ""}
                      onChange={(e) =>
                        setPublishLinks({
                          ...publishLinks,
                          [sub.id]: {
                            youtube: publishLinks[sub.id]?.youtube ?? "",
                            instagram: e.target.value,
                            facebook: publishLinks[sub.id]?.facebook ?? "",
                          },
                        })
                      }
                    />
                    <Input
                      placeholder="Facebook URL"
                      value={publishLinks[sub.id]?.facebook ?? ""}
                      onChange={(e) =>
                        setPublishLinks({
                          ...publishLinks,
                          [sub.id]: {
                            youtube: publishLinks[sub.id]?.youtube ?? "",
                            instagram: publishLinks[sub.id]?.instagram ?? "",
                            facebook: e.target.value,
                          },
                        })
                      }
                    />
                    <Button
                      size="sm"
                      variant="accent"
                      onClick={() =>
                        reviewMutation.mutate({
                          submissionId: sub.id,
                          status: "published",
                          publishedLinks: publishLinks[sub.id],
                        })
                      }
                    >
                      Mark Published
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

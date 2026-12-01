"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, ExternalLink, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface GuidelineRow {
  id: string;
  slug: string;
  titleHi: string;
  titleEn: string;
  contentHi: string;
  sourceLinks: string[];
  lastReviewedAt: string;
}

export function GuidelinesManager() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<Record<string, GuidelineRow>>({});

  const { data, isLoading } = useQuery<{ guidelines: GuidelineRow[] }>({
    queryKey: ["admin-guidelines"],
    queryFn: async () => {
      const res = await fetch("/api/guidelines");
      if (!res.ok) throw new Error("Failed to load guidelines");
      return res.json();
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (row: GuidelineRow) => {
      const res = await fetch("/api/guidelines", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(row),
      });
      if (!res.ok) throw new Error("Save failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-guidelines"] });
    },
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <BookOpen className="h-6 w-6 text-primary" />
          Editorial & Legal Guidelines
        </h1>
        <p className="text-xs text-muted-foreground mt-1">
          AI guidance, not legal advice. Admin-editable rules linked by the Safety Check engine.
        </p>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading guidelines...</p>
      ) : (
        <div className="space-y-4">
          {(data?.guidelines ?? []).map((g) => {
            const current = editing[g.slug] ?? g;
            return (
              <Card key={g.id} id={g.slug}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center justify-between gap-2">
                    <span>{current.titleHi}</span>
                    <span className="text-xs font-normal text-muted-foreground">
                      Reviewed: {new Date(g.lastReviewedAt).toLocaleDateString()}
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <Input
                    value={current.titleHi}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        [g.slug]: { ...current, titleHi: e.target.value },
                      })
                    }
                  />
                  <Textarea
                    rows={2}
                    value={current.contentHi}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        [g.slug]: { ...current, contentHi: e.target.value },
                      })
                    }
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-2">
                      {(current.sourceLinks ?? []).map((url, idx) => (
                        <a
                          key={idx}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                        >
                          <ExternalLink className="h-3 w-3" />
                          Official Source
                        </a>
                      ))}
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={saveMutation.isPending}
                      onClick={() => saveMutation.mutate(current)}
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save Rule
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

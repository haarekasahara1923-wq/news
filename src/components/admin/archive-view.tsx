"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Archive, Copy, Download, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { downloadToDevice } from "@/lib/download-client";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

interface ArchiveItem {
  exportId: string;
  fileName: string;
  format: string;
  downloadUrl: string;
  projectId: string | null;
  projectTitle: string | null;
  aspectRatio: string | null;
  kind: string | null;
  createdAt: string;
}

export function ArchiveView() {
  const router = useRouter();
  const [search, setSearch] = useState("");

  const { data, isLoading } = useQuery<{ items: ArchiveItem[] }>({
    queryKey: ["admin-archive", search],
    queryFn: async () => {
      const res = await fetch(`/api/archive?q=${encodeURIComponent(search)}`);
      if (!res.ok) throw new Error("Failed to load archive");
      return res.json();
    },
  });

  const reuseMutation = useMutation({
    mutationFn: async (projectId: string) => {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ duplicateProjectId: projectId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to duplicate");
      return json.project.id as string;
    },
    onSuccess: (newId) => router.push(`/editor/${newId}`),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Archive className="h-6 w-6 text-primary" />
          Exports Archive
        </h1>
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search by title or filename..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {isLoading ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Loading archive...
          </CardContent>
        </Card>
      ) : (data?.items ?? []).length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No exported videos or flyers yet.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {(data?.items ?? []).map((item) => (
            <Card key={item.exportId}>
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <Badge variant="default">
                      {item.format.toUpperCase()}
                    </Badge>
                    {item.aspectRatio && (
                      <Badge variant="muted">{item.aspectRatio}</Badge>
                    )}
                  </div>
                  <p className="font-semibold text-sm truncate">
                    {item.projectTitle || item.fileName}
                  </p>
                  <p className="text-xs font-mono text-muted-foreground truncate">
                    {item.fileName}
                  </p>
                </div>

                <div className="flex gap-1.5 shrink-0">
                  <Button
                    size="sm"
                    variant="default"
                    onClick={() =>
                      void downloadToDevice(item.downloadUrl, item.fileName)
                    }
                    title="Save to Device"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </Button>
                  {item.projectId && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={reuseMutation.isPending}
                      onClick={() => reuseMutation.mutate(item.projectId!)}
                      title="Duplicate & Re-use in Editor"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

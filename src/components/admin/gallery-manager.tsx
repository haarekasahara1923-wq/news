"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Film, Image as ImageIcon, Plus, Save, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { VideoUploader } from "@/components/VideoUploader";
import { uploadFileToCloudinary } from "@/lib/upload-client";

interface GalleryRow {
  id: string;
  title: string;
  description: string;
  kind: "image" | "video" | "pdf";
  mediaUrl: string;
  category: string;
  isPublished: boolean;
}

export function GalleryManager() {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState<"image" | "video" | "pdf">("image");
  const [category, setCategory] = useState("General");
  const [mediaUrl, setMediaUrl] = useState("");
  const [publicId, setPublicId] = useState("");
  const [r2Key, setR2Key] = useState("");
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [editDrafts, setEditDrafts] = useState<Record<string, GalleryRow>>({});

  const { data, isLoading } = useQuery<{ items: GalleryRow[] }>({
    queryKey: ["admin-gallery"],
    queryFn: async () => {
      const res = await fetch("/api/admin/gallery");
      if (!res.ok) throw new Error("Failed to load gallery");
      return res.json();
    },
  });

  const addMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/admin/gallery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          kind,
          category,
          mediaUrl,
          cloudinaryPublicId: publicId,
          r2Key,
          isPublished: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to add item");
    },
    onSuccess: () => {
      setTitle("");
      setDescription("");
      setMediaUrl("");
      setPublicId("");
      setR2Key("");
      queryClient.invalidateQueries({ queryKey: ["admin-gallery"] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (row: GalleryRow) => {
      const res = await fetch("/api/admin/gallery", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: row.id,
          title: row.title,
          description: row.description,
          category: row.category,
          isPublished: row.isPublished,
        }),
      });
      if (!res.ok) throw new Error("Failed to update");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-gallery"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await fetch(`/api/admin/gallery?id=${id}`, { method: "DELETE" });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-gallery"] });
    },
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">
        Public Gallery Manager (Images, Videos & PDFs)
      </h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Plus className="h-4 w-4 text-accent" />
            Add New Gallery Item
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label>Type</Label>
              <select
                className="flex h-10 w-full rounded-lg border border-border bg-card px-3 text-sm"
                value={kind}
                onChange={(e) => setKind(e.target.value as "image" | "video" | "pdf")}
              >
                <option value="image">Image (Photo / Flyer)</option>
                <option value="video">Video (MP4)</option>
                <option value="pdf">PDF (E-Paper / Bulletin)</option>
              </select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Title *</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Category</Label>
              <Input value={category} onChange={(e) => setCategory(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Select from Device Gallery *</Label>
              {kind === "video" ? (
                <VideoUploader
                  label="Choose VIDEO from Device (R2 Direct)"
                  onUploaded={(video) => {
                    setMediaUrl(video.url);
                    setPublicId("");
                    setR2Key(video.key);
                  }}
                  onDeleted={() => {
                    setMediaUrl("");
                    setR2Key("");
                  }}
                />
              ) : (
                <>
                  <label className="flex h-10 items-center gap-2 cursor-pointer rounded-lg border border-dashed border-primary/50 bg-primary/5 px-3 text-xs font-medium hover:bg-primary/10">
                    <Upload className="h-4 w-4 text-primary" />
                    <span>
                      {uploadProgress !== null
                        ? `Uploading (${uploadProgress}%)...`
                        : mediaUrl
                          ? "Uploaded from Device ✓ (Tap to change)"
                          : `Choose ${kind.toUpperCase()} from Device`}
                    </span>
                    <input
                      type="file"
                      accept={kind === "image" ? "image/*" : "application/pdf"}
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setUploadError(null);
                        setUploadProgress(0);
                        try {
                          const res = await uploadFileToCloudinary({
                            file: f,
                            onProgress: (pct) => setUploadProgress(pct),
                          });
                          setMediaUrl(res.playbackUrl || res.originalUrl);
                          setPublicId(res.cloudinaryPublicId);
                          setR2Key("");
                        } catch (err) {
                          setUploadError(
                            err instanceof Error ? err.message : "Upload failed"
                          );
                        } finally {
                          setUploadProgress(null);
                        }
                      }}
                    />
                  </label>
                  {uploadError && (
                    <p className="text-xs text-destructive">{uploadError}</p>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <Label>Description</Label>
            <Textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <Button
            variant="accent"
            disabled={!title || !mediaUrl || addMutation.isPending}
            onClick={() => addMutation.mutate()}
          >
            Publish to Public Gallery
          </Button>
        </CardContent>
      </Card>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading gallery items...</p>
      ) : (
        <div className="space-y-3">
          {(data?.items ?? []).map((item) => {
            const current = editDrafts[item.id] ?? item;
            return (
              <Card key={item.id}>
                <CardContent className="p-4 space-y-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="default" className="gap-1">
                        {item.kind === "image" && <ImageIcon className="h-3 w-3" />}
                        {item.kind === "video" && <Film className="h-3 w-3" />}
                        {item.kind === "pdf" && <FileText className="h-3 w-3" />}
                        {item.kind.toUpperCase()}
                      </Badge>
                      <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={current.isPublished}
                          onChange={(e) =>
                            setEditDrafts({
                              ...editDrafts,
                              [item.id]: { ...current, isPublished: e.target.checked },
                            })
                          }
                        />
                        Published
                      </label>
                    </div>

                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => updateMutation.mutate(current)}
                      >
                        <Save className="h-3.5 w-3.5" />
                        Save
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => deleteMutation.mutate(item.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      value={current.title}
                      onChange={(e) =>
                        setEditDrafts({
                          ...editDrafts,
                          [item.id]: { ...current, title: e.target.value },
                        })
                      }
                    />
                    <Input
                      value={current.category}
                      onChange={(e) =>
                        setEditDrafts({
                          ...editDrafts,
                          [item.id]: { ...current, category: e.target.value },
                        })
                      }
                    />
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

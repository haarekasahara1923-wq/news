"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Music, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { uploadFileToCloudinary } from "@/lib/upload-client";

interface MusicRow {
  id: string;
  title: string;
  mood: string;
  audioUrl: string;
  licenseSource: string;
  licenseNotes: string;
}

export function MusicLibrary() {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [mood, setMood] = useState("news");
  const [licenseSource, setLicenseSource] = useState("");
  const [licenseNotes, setLicenseNotes] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [uploading, setUploading] = useState(false);

  const { data } = useQuery<{ tracks: MusicRow[] }>({
    queryKey: ["music-tracks"],
    queryFn: async () => {
      const res = await fetch("/api/music");
      if (!res.ok) throw new Error("Failed to load music");
      return res.json();
    },
  });

  const addMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/music", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, mood, audioUrl, licenseSource, licenseNotes }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to save track");
    },
    onSuccess: () => {
      setTitle("");
      setLicenseSource("");
      setLicenseNotes("");
      setAudioUrl("");
      queryClient.invalidateQueries({ queryKey: ["music-tracks"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await fetch(`/api/music?id=${id}`, { method: "DELETE" });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["music-tracks"] });
    },
  });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
        <Music className="h-6 w-6 text-primary" />
        Licensed Music Library
      </h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add Background Music Track</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Track Title *</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Mood</Label>
              <Input value={mood} onChange={(e) => setMood(e.target.value)} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>License / Source Attribution * (Required)</Label>
            <Input
              placeholder="e.g., Pixabay Royalty-Free / YouTube Audio Library"
              value={licenseSource}
              onChange={(e) => setLicenseSource(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Audio File</Label>
            <label className="inline-flex items-center gap-2 cursor-pointer rounded-lg border border-border px-3 py-2 text-sm hover:bg-muted">
              <Upload className="h-4 w-4" />
              <span>{uploading ? "Uploading..." : audioUrl ? "Uploaded ✓" : "Upload MP3 / WAV"}</span>
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  setUploading(true);
                  try {
                    const res = await uploadFileToCloudinary({ file: f });
                    setAudioUrl(res.originalUrl);
                  } finally {
                    setUploading(false);
                  }
                }}
              />
            </label>
          </div>

          {addMutation.isError && (
            <p className="text-xs text-destructive">
              {(addMutation.error as Error).message}
            </p>
          )}

          <Button
            disabled={!title || !audioUrl || !licenseSource || addMutation.isPending}
            onClick={() => addMutation.mutate()}
          >
            Save Track
          </Button>
        </CardContent>
      </Card>

      <div className="space-y-2">
        {(data?.tracks ?? []).map((t) => (
          <Card key={t.id}>
            <CardContent className="p-4 flex items-center justify-between gap-4">
              <div>
                <p className="font-semibold text-sm">{t.title}</p>
                <p className="text-xs text-muted-foreground">
                  {t.mood} • License: {t.licenseSource}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <audio controls src={t.audioUrl} className="h-8 w-44" />
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => deleteMutation.mutate(t.id)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

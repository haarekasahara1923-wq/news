"use client";

import { useRef, useState } from "react";
import {
  FileText,
  Film,
  Image as ImageIcon,
  Music,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { uploadFileToCloudinary } from "@/lib/upload-client";
import type { MediaAttachmentInput } from "@/lib/validation/submission";

interface PendingUpload {
  localId: string;
  file: File;
  progress: number;
  error?: string;
}

interface MediaUploaderProps {
  items: MediaAttachmentInput[];
  onChange: (next: MediaAttachmentInput[]) => void;
  submissionId?: string;
}

export function MediaUploader({
  items,
  onChange,
  submissionId,
}: MediaUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const idCounterRef = useRef(0);
  const [pending, setPending] = useState<PendingUpload[]>([]);

  const handleFiles = async (files: FileList | File[]) => {
    const fileList = Array.from(files);
    for (const file of fileList) {
      idCounterRef.current += 1;
      const localId = `upload-${idCounterRef.current}`;
      setPending((prev) => [...prev, { localId, file, progress: 0 }]);

      try {
        const uploaded = await uploadFileToCloudinary({
          file,
          submissionId,
          onProgress: (pct) => {
            setPending((prev) =>
              prev.map((p) => (p.localId === localId ? { ...p, progress: pct } : p))
            );
          },
        });
        setPending((prev) => prev.filter((p) => p.localId !== localId));
        onChange([
          ...items,
          {
            kind: uploaded.kind,
            fileName: uploaded.fileName,
            cloudinaryPublicId: uploaded.cloudinaryPublicId,
            originalUrl: uploaded.originalUrl,
            playbackUrl: uploaded.playbackUrl,
            width: uploaded.width,
            height: uploaded.height,
            durationSec: uploaded.durationSec,
            bytes: uploaded.bytes,
          },
        ]);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Upload failed";
        setPending((prev) =>
          prev.map((p) => (p.localId === localId ? { ...p, error: message } : p))
        );
      }
    }
  };

  const retryPending = (item: PendingUpload) => {
    setPending((prev) => prev.filter((p) => p.localId !== item.localId));
    void handleFiles([item.file]);
  };

  const removeItem = (idx: number) => {
    onChange(items.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-dashed border-border bg-muted/40 p-4 text-center">
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/*,video/*,audio/*,application/pdf"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              void handleFiles(e.target.files);
              e.target.value = "";
            }
          }}
        />
        <Button
          type="button"
          variant="outline"
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="h-4 w-4" />
          Upload Photos / Videos / Audio / PDF
        </Button>
        <p className="mt-2 text-xs text-muted-foreground">
          Tip: Ask reporters to send media as a <strong>Document</strong> on
          WhatsApp to keep original quality.
        </p>
      </div>

      {pending.map((p) => (
        <div
          key={p.localId}
          className="rounded-lg border border-border bg-card p-3 text-xs space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium truncate">{p.file.name}</span>
            {p.error ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => retryPending(p)}
              >
                <RefreshCw className="h-3 w-3" />
                Retry
              </Button>
            ) : (
              <span className="font-mono text-primary">{p.progress}%</span>
            )}
          </div>
          {p.error ? (
            <p className="text-destructive">{p.error}</p>
          ) : (
            <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-primary transition-all"
                style={{ width: `${p.progress}%` }}
              />
            </div>
          )}
        </div>
      ))}

      {items.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {items.map((m, idx) => (
            <div
              key={`${m.cloudinaryPublicId}-${idx}`}
              className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card p-2.5 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                {m.kind === "image" && <ImageIcon className="h-4 w-4 text-primary shrink-0" />}
                {m.kind === "video" && <Film className="h-4 w-4 text-accent shrink-0" />}
                {m.kind === "audio" && <Music className="h-4 w-4 text-emerald-500 shrink-0" />}
                {m.kind === "pdf" && <FileText className="h-4 w-4 text-amber-500 shrink-0" />}
                <span className="truncate font-medium">{m.fileName}</span>
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={() => removeItem(idx)}
                aria-label="Remove media"
              >
                <Trash2 className="h-3.5 w-3.5 text-destructive" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Film,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export interface UploadedVideoInfo {
  id: string;
  url: string;
  key: string;
  size: number;
  mimeType: string;
  userId: string;
  createdAt: string;
  fileName: string;
}

interface VideoUploaderProps {
  submissionId?: string | null;
  maxSizeMb?: number;
  onUploaded: (video: UploadedVideoInfo) => void;
  onDeleted?: (video: UploadedVideoInfo) => void;
  showPreview?: boolean;
  label?: string;
}

const ALLOWED_VIDEO_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);

function resolveVideoMimeType(file: File): string | null {
  const type = (file.type || "").toLowerCase();
  if (ALLOWED_VIDEO_TYPES.has(type)) return type;
  const name = file.name.toLowerCase();
  if (name.endsWith(".mp4") || name.endsWith(".m4v")) return "video/mp4";
  if (name.endsWith(".webm")) return "video/webm";
  if (name.endsWith(".mov")) return "video/quicktime";
  return null;
}

function formatMb(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1);
}

export function VideoUploader({
  submissionId,
  maxSizeMb = 500,
  onUploaded,
  onDeleted,
  showPreview = true,
  label = "Upload Video (R2 Direct)",
}: VideoUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [status, setStatus] = useState<
    "idle" | "uploading" | "finalizing" | "success" | "error" | "cancelled"
  >("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [uploadedVideo, setUploadedVideo] = useState<UploadedVideoInfo | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  const isBusy = status === "uploading" || status === "finalizing";

  useEffect(() => {
    if (!isBusy) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue =
        "Video upload chal raha hai. Page chhodne par upload cancel ho jayega.";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isBusy]);

  const startUpload = async (file: File) => {
    const mimeType = resolveVideoMimeType(file);
    if (!mimeType) {
      setError(
        "Sirf MP4, WebM ya MOV (.quicktime) video upload kar sakte hain. (Only MP4, WebM, MOV supported)"
      );
      setStatus("error");
      return;
    }

    const maxBytes = maxSizeMb * 1024 * 1024;
    if (file.size > maxBytes) {
      setError(
        `Video size ${formatMb(file.size)} MB hai, jo ${maxSizeMb} MB limit se zyada hai. Chhota video chunein.`
      );
      setStatus("error");
      return;
    }

    if (file.size <= 0) {
      setError("Ye video file khali (0 bytes) hai.");
      setStatus("error");
      return;
    }

    setSelectedFile(file);
    setError(null);
    setProgress(0);
    setStatus("uploading");

    try {
      const urlRes = await fetch("/api/upload/video-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: file.name,
          fileType: mimeType,
          fileSize: file.size,
        }),
      });

      const urlData = (await urlRes.json()) as {
        uploadUrl?: string;
        key?: string;
        publicUrl?: string;
        error?: string;
      };

      if (!urlRes.ok || !urlData.uploadUrl || !urlData.key) {
        throw new Error(
          urlData.error ?? "Upload URL generate nahi ho paya. Dobara koshish karein."
        );
      }

      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhrRef.current = xhr;
        xhr.open("PUT", urlData.uploadUrl!);
        xhr.setRequestHeader("Content-Type", mimeType);

        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable && e.total > 0) {
            const pct = Math.min(99, Math.round((e.loaded / e.total) * 100));
            setProgress(pct);
          }
        };

        xhr.onload = () => {
          xhrRef.current = null;
          if (xhr.status >= 200 && xhr.status < 300) {
            setProgress(100);
            resolve();
          } else {
            reject(
              new Error(
                `R2 upload fail hua (status ${xhr.status}). Internet check karke Retry karein.`
              )
            );
          }
        };

        xhr.onerror = () => {
          xhrRef.current = null;
          reject(
            new Error(
              "Network error: R2 server se connection toot gaya. Retry karein."
            )
          );
        };

        xhr.onabort = () => {
          xhrRef.current = null;
          reject(new Error("__CANCELLED__"));
        };

        xhr.send(file);
      });

      setStatus("finalizing");

      const completeRes = await fetch("/api/upload/video-complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: urlData.key,
          fileName: file.name,
          mimeType,
          fileSize: file.size,
          submissionId: submissionId ?? null,
        }),
      });

      const completeData = (await completeRes.json()) as {
        video?: UploadedVideoInfo;
        error?: string;
      };

      if (!completeRes.ok || !completeData.video) {
        throw new Error(
          completeData.error ??
            "Video verify nahi ho paya. Kripya dobara upload karein."
        );
      }

      setUploadedVideo(completeData.video);
      setStatus("success");
      onUploaded(completeData.video);
    } catch (err) {
      if (err instanceof Error && err.message === "__CANCELLED__") {
        setStatus("cancelled");
        setError("Upload cancel kar diya gaya.");
        return;
      }
      setStatus("error");
      setError(
        err instanceof Error
          ? err.message
          : "Video upload fail hua. Retry karein."
      );
    }
  };

  const handleCancel = () => {
    if (xhrRef.current) {
      xhrRef.current.abort();
      xhrRef.current = null;
    }
  };

  const handleRetry = () => {
    if (selectedFile) {
      void startUpload(selectedFile);
    }
  };

  const handleDeleteUploaded = async () => {
    if (!uploadedVideo) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/upload/video?id=${encodeURIComponent(uploadedVideo.id)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "Delete failed");
      }
      const deleted = uploadedVideo;
      setUploadedVideo(null);
      setSelectedFile(null);
      setProgress(0);
      setStatus("idle");
      onDeleted?.(deleted);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Video delete nahi ho paya.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-dashed border-border bg-muted/30 p-4 text-center">
        <input
          ref={inputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
          className="hidden"
          disabled={isBusy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              void startUpload(file);
              e.target.value = "";
            }
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={isBusy}
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="h-4 w-4" />
          {label}
        </Button>
        <p className="mt-2 text-xs text-muted-foreground">
          MP4, WebM, MOV supported • Max {maxSizeMb} MB (Direct Cloudflare R2)
        </p>
      </div>

      {selectedFile && status !== "idle" && (
        <div className="rounded-lg border border-border bg-card p-3 text-xs space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Film className="h-4 w-4 text-primary shrink-0" />
              <span className="font-medium truncate">{selectedFile.name}</span>
              <span className="text-muted-foreground shrink-0">
                ({formatMb(selectedFile.size)} MB)
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {status === "uploading" && (
                <>
                  <span className="font-mono text-primary">{progress}%</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={handleCancel}
                    aria-label="Cancel upload"
                  >
                    <X className="h-3.5 w-3.5 text-destructive" />
                    Cancel
                  </Button>
                </>
              )}
              {status === "finalizing" && (
                <span className="text-primary font-medium">Verifying...</span>
              )}
              {(status === "error" || status === "cancelled") && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleRetry}
                >
                  <RefreshCw className="h-3 w-3" />
                  Retry
                </Button>
              )}
              {status === "success" && (
                <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Uploaded
                </span>
              )}
            </div>
          </div>

          {(status === "uploading" || status === "finalizing") && (
            <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-primary transition-all duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}

          {error && <p className="text-destructive">{error}</p>}
        </div>
      )}

      {showPreview && uploadedVideo && (
        <div className="rounded-lg border border-border bg-card p-2.5 space-y-2">
          <video
            src={uploadedVideo.url}
            controls
            preload="metadata"
            playsInline
            className="w-full max-h-64 rounded-md bg-black"
          />
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-muted-foreground truncate">
              {uploadedVideo.fileName}
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={deleting}
              onClick={() => void handleDeleteUploaded()}
            >
              <Trash2 className="h-3.5 w-3.5 text-destructive" />
              {deleting ? "Deleting..." : "Remove"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

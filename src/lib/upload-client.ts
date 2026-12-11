import type { MediaAttachmentInput } from "@/lib/validation/submission";

export type UploadProgressCallback = (pct: number) => void;

export function detectMediaKind(
  file: File
): "image" | "video" | "audio" | "pdf" | null {
  const type = (file.type || "").toLowerCase();
  const name = file.name.toLowerCase();
  if (type.startsWith("image/")) return "image";
  if (type.startsWith("video/")) return "video";
  if (type.startsWith("audio/")) return "audio";
  if (type === "application/pdf" || name.endsWith(".pdf")) {
    return "pdf";
  }
  if (/\.(mp3|wav|m4a|aac|ogg|flac|opus|wma|amr)$/i.test(name)) {
    return "audio";
  }
  if (/\.(mp4|mov|webm|mkv|avi|m4v|3gp)$/i.test(name)) {
    return "video";
  }
  if (/\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(name)) {
    return "image";
  }
  return null;
}

interface SignResponse {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  resourceType: string;
  uploadUrl: string;
  maxBytes: number;
  type: string;
  eager?: string;
  eagerAsync?: boolean;
}

function sendXhr(
  url: string,
  formData: FormData,
  headers: Record<string, string>,
  onProgress: (loaded: number, total: number) => void
): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded, e.total);
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed);
        } else {
          const rawMsg = String(parsed?.error?.message ?? `Upload failed (${xhr.status})`);
          const friendly =
            /maximum|too large|file size/i.test(rawMsg)
              ? `${rawMsg} (Note: Cloudinary Free plan caps single videos at 100 MB; upgrade Cloudinary plan for up to 2 GB)`
              : rawMsg;
          reject(new Error(friendly));
        }
      } catch {
        reject(new Error(`Upload failed (${xhr.status})`));
      }
    };

    xhr.onerror = () => reject(new Error("Network error during upload"));
    xhr.send(formData);
  });
}

const CHUNK_SIZE = 20 * 1024 * 1024; // 20 MB chunks for large videos

const ALLOWED_R2_VIDEO_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);

function resolveR2VideoMimeType(file: File): string {
  const type = (file.type || "").toLowerCase();
  if (ALLOWED_R2_VIDEO_TYPES.has(type)) return type;
  const name = file.name.toLowerCase();
  if (name.endsWith(".webm")) return "video/webm";
  if (name.endsWith(".mov")) return "video/quicktime";
  return "video/mp4";
}

export async function uploadVideoToR2(options: {
  file: File;
  submissionId?: string;
  onProgress?: UploadProgressCallback;
}): Promise<MediaAttachmentInput & { publicId: string; secureUrl: string }> {
  const mimeType = resolveR2VideoMimeType(options.file);

  const urlRes = await fetch("/api/upload/video-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fileName: options.file.name,
      fileType: mimeType,
      fileSize: options.file.size,
    }),
  });

  const urlData = (await urlRes.json()) as {
    uploadUrl?: string;
    key?: string;
    publicUrl?: string;
    error?: string;
  };

  if (!urlRes.ok || !urlData.uploadUrl || !urlData.key) {
    throw new Error(urlData.error ?? "Failed to get video upload URL");
  }

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", urlData.uploadUrl!);
    xhr.setRequestHeader("Content-Type", mimeType);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) {
        options.onProgress?.(Math.min(99, Math.round((e.loaded / e.total) * 100)));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`R2 upload failed (${xhr.status})`));
      }
    };

    xhr.onerror = () =>
      reject(
        new Error(
          "Network/CORS error during R2 video upload. Check R2 CORS policy allows PUT & Content-Type."
        )
      );
    xhr.send(options.file);
  });

  const completeRes = await fetch("/api/upload/video-complete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      key: urlData.key,
      fileName: options.file.name,
      mimeType,
      fileSize: options.file.size,
      submissionId: options.submissionId ?? null,
    }),
  });

  const completeData = (await completeRes.json()) as {
    video?: {
      id: string;
      url: string;
      key: string;
      size: number;
      mimeType: string;
      fileName: string;
    };
    error?: string;
  };

  if (!completeRes.ok || !completeData.video) {
    throw new Error(completeData.error ?? "Failed to finalize video upload");
  }

  options.onProgress?.(100);

  return {
    kind: "video",
    fileName: options.file.name,
    cloudinaryPublicId: "",
    r2Key: completeData.video.key,
    mimeType: completeData.video.mimeType,
    originalUrl: completeData.video.url,
    playbackUrl: completeData.video.url,
    width: null,
    height: null,
    durationSec: null,
    bytes: completeData.video.size,
    publicId: completeData.video.key,
    secureUrl: completeData.video.url,
  };
}

export async function uploadFileToCloudinary(options: {
  file: File;
  kindOverride?: "reporter_doc";
  submissionId?: string;
  reporterUserId?: string;
  onProgress?: UploadProgressCallback;
}): Promise<MediaAttachmentInput & { publicId: string; secureUrl: string }> {
  const detected = options.kindOverride ?? detectMediaKind(options.file);
  if (!detected) {
    throw new Error(`Unsupported file type: ${options.file.name}`);
  }

  // Route video uploads directly to Cloudflare R2 (images/audio/pdf stay on Cloudinary)
  if (detected === "video") {
    return uploadVideoToR2({
      file: options.file,
      submissionId: options.submissionId,
      onProgress: options.onProgress,
    });
  }

  const signRes = await fetch("/api/uploads/sign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      kind: detected,
      submissionId: options.submissionId,
      reporterUserId: options.reporterUserId,
      bytes: options.file.size,
    }),
  });

  const signData = (await signRes.json()) as SignResponse & { error?: string };
  if (!signRes.ok) {
    throw new Error(signData.error ?? "Failed to sign upload");
  }

  const buildBaseForm = () => {
    const fd = new FormData();
    fd.append("api_key", signData.apiKey);
    fd.append("timestamp", String(signData.timestamp));
    fd.append("signature", signData.signature);
    fd.append("folder", signData.folder);
    if (signData.type === "authenticated") {
      fd.append("type", "authenticated");
    }
    if (signData.eager) {
      fd.append("eager", signData.eager);
      fd.append("eager_async", "true");
    }
    return fd;
  };

  let cldResp: Record<string, unknown> = {};

  if (options.file.size <= CHUNK_SIZE) {
    const fd = buildBaseForm();
    fd.append("file", options.file);
    cldResp = await sendXhr(signData.uploadUrl, fd, {}, (loaded, total) => {
      options.onProgress?.(Math.round((loaded / total) * 100));
    });
  } else {
    const uniqueId = `goonj-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const totalBytes = options.file.size;
    let start = 0;

    while (start < totalBytes) {
      const end = Math.min(start + CHUNK_SIZE, totalBytes);
      const chunk = options.file.slice(start, end);
      const fd = buildBaseForm();
      fd.append("file", chunk, options.file.name);

      cldResp = await sendXhr(
        signData.uploadUrl,
        fd,
        {
          "X-Unique-Upload-Id": uniqueId,
          "Content-Range": `bytes ${start}-${end - 1}/${totalBytes}`,
        },
        (loaded) => {
          const overall = Math.min(100, Math.round(((start + loaded) / totalBytes) * 100));
          options.onProgress?.(overall);
        }
      );
      start = end;
    }
  }

  options.onProgress?.(100);

  const eagerList = Array.isArray(cldResp.eager)
    ? (cldResp.eager as Array<{ secure_url?: string }>)
    : [];

  const playbackUrl = eagerList[0]?.secure_url ?? null;

  const publicId = String(cldResp.public_id ?? "");
  const secureUrl = String(cldResp.secure_url ?? "");

  return {
    kind: detected === "reporter_doc" ? "image" : detected,
    fileName: options.file.name,
    cloudinaryPublicId: publicId,
    originalUrl: secureUrl,
    playbackUrl,
    width: typeof cldResp.width === "number" ? cldResp.width : null,
    height: typeof cldResp.height === "number" ? cldResp.height : null,
    durationSec: typeof cldResp.duration === "number" ? cldResp.duration : null,
    bytes: typeof cldResp.bytes === "number" ? cldResp.bytes : options.file.size,
    publicId,
    secureUrl,
  };
}

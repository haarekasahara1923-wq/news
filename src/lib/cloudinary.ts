import { v2 as cloudinary } from "cloudinary";
import { getServerEnv } from "./env";

export type UploadKind = "image" | "video" | "audio" | "pdf" | "reporter_doc";

export function configureCloudinary() {
  const env = getServerEnv();
  if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
    throw new Error("Cloudinary environment variables are not configured");
  }
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  return { cloudinary, env };
}

export function getMaxBytesForKind(kind: UploadKind): number {
  const env = getServerEnv();
  switch (kind) {
    case "image":
    case "reporter_doc":
      return env.MAX_IMAGE_MB * 1024 * 1024;
    case "video":
      return env.MAX_VIDEO_MB * 1024 * 1024;
    case "audio":
      return env.MAX_AUDIO_MB * 1024 * 1024;
    case "pdf":
      return env.MAX_PDF_MB * 1024 * 1024;
  }
}

export function getResourceTypeForKind(kind: UploadKind): "image" | "video" | "raw" {
  switch (kind) {
    case "image":
    case "reporter_doc":
      return "image";
    case "video":
    case "audio":
      return "video"; // Cloudinary uses 'video' resource_type for both video and audio
    case "pdf":
      return "raw";
  }
}

export function createSignedUploadParams(options: {
  kind: UploadKind;
  folderSuffix: string;
}) {
  const { cloudinary: cld, env } = configureCloudinary();
  const timestamp = Math.round(Date.now() / 1000);
  const folder = `${env.CLOUDINARY_FOLDER}/${options.folderSuffix}`;
  const isPrivate = options.kind === "reporter_doc";
  const resourceType = getResourceTypeForKind(options.kind);

  const paramsToSign: Record<string, string | number | boolean> = {
    timestamp,
    folder,
  };

  if (isPrivate) {
    paramsToSign.type = "authenticated";
  }

  // Generate H.264/AAC MP4 derivative for HEVC phone videos without overwriting original
  if (options.kind === "video") {
    paramsToSign.eager = "vc_h264,ac_aac/mp4";
    paramsToSign.eager_async = true;
  }

  const signature = cld.utils.api_sign_request(
    paramsToSign,
    env.CLOUDINARY_API_SECRET
  );

  return {
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    timestamp,
    signature,
    folder,
    resourceType,
    uploadUrl: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/${resourceType}/upload`,
    maxBytes: getMaxBytesForKind(options.kind),
    type: isPrivate ? "authenticated" : "upload",
    eager: options.kind === "video" ? "vc_h264,ac_aac/mp4" : undefined,
    eagerAsync: options.kind === "video" ? true : undefined,
  };
}

/**
 * Generates a short-lived signed URL for private reporter ID documents.
 */
export function getPrivateDocSignedUrl(publicId: string): string {
  const { cloudinary: cld } = configureCloudinary();
  return cld.url(publicId, {
    type: "authenticated",
    sign_url: true,
    expires_at: Math.floor(Date.now() / 1000) + 300, // 5 minutes
    secure: true,
  });
}

/**
 * SSRF-safe media URL validator: allows URLs from our configured Cloudinary cloud or Cloudflare R2 public URL.
 */
export function isAllowedMediaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    if (
      cloudName &&
      parsed.hostname === "res.cloudinary.com" &&
      parsed.pathname.startsWith(`/${cloudName}/`)
    ) {
      return true;
    }

    const r2PublicUrl = (process.env.R2_PUBLIC_URL ?? "").trim().replace(/\/+$/, "");
    if (r2PublicUrl) {
      const r2Parsed = new URL(r2PublicUrl);
      const prefix = r2Parsed.pathname === "/" ? "/" : `${r2Parsed.pathname}/`;
      if (parsed.origin === r2Parsed.origin && parsed.pathname.startsWith(prefix)) {
        return true;
      }
    }

    return false;
  } catch {
    return false;
  }
}

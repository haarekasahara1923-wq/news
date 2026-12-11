import "server-only";
import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";

export const ALLOWED_VIDEO_MIME_TYPES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
] as const;

export type AllowedVideoMimeType = (typeof ALLOWED_VIDEO_MIME_TYPES)[number];

let cachedR2Client: S3Client | null = null;

export function getR2Config() {
  const accountId = (process.env.R2_ACCOUNT_ID ?? "").trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID ?? "").trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY ?? "").trim();
  const bucketName = (process.env.R2_BUCKET_NAME ?? "").trim();
  const publicUrl = (process.env.R2_PUBLIC_URL ?? "").trim().replace(/\/+$/, "");

  const maxVideoSizeMbRaw = Number(process.env.MAX_VIDEO_SIZE_MB ?? 500);
  const maxVideoSizeMb =
    Number.isFinite(maxVideoSizeMbRaw) && maxVideoSizeMbRaw > 0
      ? maxVideoSizeMbRaw
      : 500;

  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName || !publicUrl) {
    throw new Error(
      "Cloudflare R2 environment variables (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_PUBLIC_URL) are not configured"
    );
  }

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    publicUrl,
    maxVideoSizeMb,
    maxVideoBytes: maxVideoSizeMb * 1024 * 1024,
  };
}

export function getMaxVideoBytes(): number {
  const raw = Number(process.env.MAX_VIDEO_SIZE_MB ?? 500);
  const mb = Number.isFinite(raw) && raw > 0 ? raw : 500;
  return mb * 1024 * 1024;
}

export function getR2Client(): S3Client {
  if (cachedR2Client) return cachedR2Client;
  const { accountId, accessKeyId, secretAccessKey } = getR2Config();
  cachedR2Client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });
  return cachedR2Client;
}

export function sanitizeVideoFileName(fileName: string): string {
  const trimmed = fileName.trim();
  const sanitized = trimmed
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return sanitized.slice(0, 120) || "video.mp4";
}

export function buildR2PublicUrl(key: string): string {
  const { publicUrl } = getR2Config();
  const cleanKey = key.replace(/^\/+/, "");
  return `${publicUrl}/${cleanKey}`;
}

export function isAllowedR2Url(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const base = (process.env.R2_PUBLIC_URL ?? "").trim().replace(/\/+$/, "");
    if (!base) return false;
    const baseParsed = new URL(base);
    return (
      parsed.origin === baseParsed.origin &&
      parsed.pathname.startsWith(baseParsed.pathname === "/" ? "/" : `${baseParsed.pathname}/`)
    );
  } catch {
    return false;
  }
}

export function extractR2KeyFromUrl(rawUrl: string): string | null {
  try {
    if (!isAllowedR2Url(rawUrl)) return null;
    const parsed = new URL(rawUrl);
    const base = (process.env.R2_PUBLIC_URL ?? "").trim().replace(/\/+$/, "");
    const baseParsed = new URL(base);
    const prefix = baseParsed.pathname === "/" ? "/" : `${baseParsed.pathname}/`;
    const key = parsed.pathname.slice(prefix.length).replace(/^\/+/, "");
    return key || null;
  } catch {
    return null;
  }
}

export async function deleteR2Object(key: string): Promise<void> {
  if (!key) return;
  const { bucketName } = getR2Config();
  const client = getR2Client();
  await client.send(
    new DeleteObjectCommand({
      Bucket: bucketName,
      Key: key,
    })
  );
}

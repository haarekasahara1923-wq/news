import { NextResponse } from "next/server";
import { HeadObjectCommand } from "@aws-sdk/client-s3";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import { getDb, mediaAssets } from "@/db";
import {
  ALLOWED_VIDEO_MIME_TYPES,
  buildR2PublicUrl,
  deleteR2Object,
  getR2Client,
  getR2Config,
} from "@/lib/r2";

export const runtime = "nodejs";

const videoCompleteSchema = z.object({
  key: z.string().trim().min(1, "key is required"),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.enum(ALLOWED_VIDEO_MIME_TYPES),
  fileSize: z.number().int().positive().optional(),
  submissionId: z.string().uuid().optional().nullable(),
});

export async function POST(req: Request) {
  try {
    const user = await requireApiUser();
    const body = await req.json();
    const parsed = videoCompleteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request payload" },
        { status: 400 }
      );
    }

    const { key, fileName, mimeType, submissionId } = parsed.data;

    // Security: ensure user can only claim keys under their own prefix
    if (!key.startsWith(`videos/${user.id}/`)) {
      return NextResponse.json(
        { error: "Forbidden: you cannot claim another user's video" },
        { status: 403 }
      );
    }

    const { bucketName, maxVideoBytes, maxVideoSizeMb } = getR2Config();
    const client = getR2Client();

    let contentLength = 0;
    try {
      const head = await client.send(
        new HeadObjectCommand({
          Bucket: bucketName,
          Key: key,
        })
      );
      contentLength = Number(head.ContentLength ?? 0);
    } catch {
      return NextResponse.json(
        { error: "Uploaded video not found on R2 storage" },
        { status: 400 }
      );
    }

    if (contentLength <= 0 || contentLength > maxVideoBytes) {
      try {
        await deleteR2Object(key);
      } catch (delErr) {
        console.warn("Failed to delete oversized/empty R2 object:", delErr);
      }
      return NextResponse.json(
        {
          error:
            contentLength <= 0
              ? "Uploaded video is empty"
              : `Uploaded video exceeds ${maxVideoSizeMb} MB limit and was removed`,
        },
        { status: 400 }
      );
    }

    const publicUrl = buildR2PublicUrl(key);
    const db = getDb();

    const [created] = await db
      .insert(mediaAssets)
      .values({
        submissionId: submissionId ?? null,
        uploadedBy: user.id,
        kind: "video",
        fileName: fileName.slice(0, 255),
        cloudinaryPublicId: "",
        r2Key: key,
        mimeType,
        originalUrl: publicUrl,
        playbackUrl: publicUrl,
        bytes: contentLength,
      })
      .returning({
        id: mediaAssets.id,
        originalUrl: mediaAssets.originalUrl,
        r2Key: mediaAssets.r2Key,
        bytes: mediaAssets.bytes,
        mimeType: mediaAssets.mimeType,
        uploadedBy: mediaAssets.uploadedBy,
        createdAt: mediaAssets.createdAt,
      });

    return NextResponse.json(
      {
        video: {
          id: created.id,
          url: created.originalUrl,
          key: created.r2Key ?? key,
          size: created.bytes ?? contentLength,
          mimeType: created.mimeType ?? mimeType,
          userId: created.uploadedBy,
          createdAt: created.createdAt,
          fileName: fileName.slice(0, 255),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (msg === "FORBIDDEN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    console.error("R2 video-complete error:", err);
    return NextResponse.json(
      { error: "Failed to finalize video upload" },
      { status: 500 }
    );
  }
}

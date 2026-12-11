import { NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import {
  ALLOWED_VIDEO_MIME_TYPES,
  buildR2PublicUrl,
  getR2Client,
  getR2Config,
  sanitizeVideoFileName,
} from "@/lib/r2";

export const runtime = "nodejs";

const videoUrlSchema = z.object({
  fileName: z.string().trim().min(1, "fileName is required").max(255),
  fileType: z.enum(ALLOWED_VIDEO_MIME_TYPES),
  fileSize: z.number().int().positive("fileSize must be positive"),
});

export async function POST(req: Request) {
  try {
    const user = await requireApiUser();
    const body = await req.json();
    const parsed = videoUrlSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid video upload request" },
        { status: 400 }
      );
    }

    const { fileName, fileType, fileSize } = parsed.data;
    const { bucketName, maxVideoBytes, maxVideoSizeMb } = getR2Config();

    if (fileSize > maxVideoBytes) {
      return NextResponse.json(
        {
          error: `Video size exceeds maximum allowed limit of ${maxVideoSizeMb} MB`,
        },
        { status: 400 }
      );
    }

    const sanitized = sanitizeVideoFileName(fileName);
    const key = `videos/${user.id}/${Date.now()}-${sanitized}`;

    const client = getR2Client();
    const command = new PutObjectCommand({
      Bucket: bucketName,
      Key: key,
      ContentType: fileType,
    });

    const uploadUrl = await getSignedUrl(client, command, { expiresIn: 900 });
    const publicUrl = buildR2PublicUrl(key);

    return NextResponse.json({
      uploadUrl,
      key,
      publicUrl,
      maxVideoSizeMb,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (msg === "FORBIDDEN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    console.error("R2 video-url error:", err);
    return NextResponse.json(
      { error: "Failed to generate video upload URL" },
      { status: 500 }
    );
  }
}

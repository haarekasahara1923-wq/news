import { NextResponse } from "next/server";
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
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

const PART_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB parts for faster parallel upload (R2 min is 5 MB)

const initSchema = z.object({
  action: z.literal("init"),
  fileName: z.string().trim().min(1).max(255),
  fileType: z.enum(ALLOWED_VIDEO_MIME_TYPES),
  fileSize: z.number().int().positive(),
});

const completeSchema = z.object({
  action: z.literal("complete"),
  key: z.string().trim().min(1),
  uploadId: z.string().trim().min(1),
  parts: z
    .array(
      z.object({
        PartNumber: z.number().int().positive(),
        ETag: z.string().min(1),
      })
    )
    .min(1),
});

const abortSchema = z.object({
  action: z.literal("abort"),
  key: z.string().trim().min(1),
  uploadId: z.string().trim().min(1),
});

const multipartSchema = z.discriminatedUnion("action", [
  initSchema,
  completeSchema,
  abortSchema,
]);

export async function POST(req: Request) {
  try {
    const user = await requireApiUser();
    const body = await req.json();
    const parsed = multipartSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid multipart request" },
        { status: 400 }
      );
    }

    const { bucketName, maxVideoBytes, maxVideoSizeMb } = getR2Config();
    const client = getR2Client();
    const data = parsed.data;

    if (data.action === "init") {
      if (data.fileSize > maxVideoBytes) {
        return NextResponse.json(
          { error: `Video size exceeds ${maxVideoSizeMb} MB limit` },
          { status: 400 }
        );
      }

      const sanitized = sanitizeVideoFileName(data.fileName);
      const key = `videos/${user.id}/${Date.now()}-${sanitized}`;

      const created = await client.send(
        new CreateMultipartUploadCommand({
          Bucket: bucketName,
          Key: key,
          ContentType: data.fileType,
        })
      );

      if (!created.UploadId) {
        throw new Error("R2 did not return UploadId");
      }

      const partCount = Math.ceil(data.fileSize / PART_SIZE_BYTES);
      const partUrls = await Promise.all(
        Array.from({ length: partCount }, async (_, idx) => {
          const partNumber = idx + 1;
          const url = await getSignedUrl(
            client,
            new UploadPartCommand({
              Bucket: bucketName,
              Key: key,
              UploadId: created.UploadId,
              PartNumber: partNumber,
            }),
            { expiresIn: 1800 }
          );
          return { partNumber, url };
        })
      );

      return NextResponse.json({
        uploadId: created.UploadId,
        key,
        publicUrl: buildR2PublicUrl(key),
        partSize: PART_SIZE_BYTES,
        partUrls,
      });
    }

    if (!data.key.startsWith(`videos/${user.id}/`)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (data.action === "complete") {
      const sortedParts = [...data.parts].sort(
        (a, b) => a.PartNumber - b.PartNumber
      );
      await client.send(
        new CompleteMultipartUploadCommand({
          Bucket: bucketName,
          Key: data.key,
          UploadId: data.uploadId,
          MultipartUpload: { Parts: sortedParts },
        })
      );
      return NextResponse.json({ ok: true, key: data.key });
    }

    // abort
    await client.send(
      new AbortMultipartUploadCommand({
        Bucket: bucketName,
        Key: data.key,
        UploadId: data.uploadId,
      })
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (msg === "FORBIDDEN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    console.error("R2 multipart error:", err);
    return NextResponse.json(
      { error: "Multipart video upload failed" },
      { status: 500 }
    );
  }
}

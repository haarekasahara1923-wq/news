import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import { createSignedUploadParams } from "@/lib/cloudinary";

const signRequestSchema = z.object({
  kind: z.enum(["image", "video", "audio", "pdf", "reporter_doc"]),
  submissionId: z.string().uuid().optional(),
  reporterUserId: z.string().uuid().optional(),
  bytes: z.number().int().positive(),
});

export async function POST(req: Request) {
  try {
    const user = await requireApiUser();
    const body = await req.json();
    const parsed = signRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid upload request" },
        { status: 400 }
      );
    }

    const { kind, submissionId, reporterUserId, bytes } = parsed.data;

    if (kind === "video") {
      return NextResponse.json(
        { error: "Video uploads must use Cloudflare R2 (/api/upload/video-url)" },
        { status: 400 }
      );
    }

    if (kind === "reporter_doc" && user.role !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const folderSuffix =
      kind === "reporter_doc"
        ? `reporters/${reporterUserId ?? user.id}`
        : `news/${submissionId ?? `staging/${user.id}`}`;

    const signed = createSignedUploadParams({ kind, folderSuffix });

    if (bytes > signed.maxBytes) {
      const maxMb = Math.round(signed.maxBytes / (1024 * 1024));
      return NextResponse.json(
        { error: `File exceeds maximum allowed size of ${maxMb} MB for ${kind}` },
        { status: 400 }
      );
    }

    return NextResponse.json(signed);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    console.error("Upload sign error:", err);
    return NextResponse.json(
      { error: "Upload signing failed. Check Cloudinary configuration." },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import { getDb, mediaAssets } from "@/db";
import { deleteR2Object, extractR2KeyFromUrl } from "@/lib/r2";

export const runtime = "nodejs";

const deleteVideoSchema = z.object({
  id: z.string().uuid().optional(),
  key: z.string().trim().min(1).optional(),
});

export async function DELETE(req: Request) {
  try {
    const user = await requireApiUser();
    const { searchParams } = new URL(req.url);
    const idParam = searchParams.get("id") ?? undefined;
    const keyParam = searchParams.get("key") ?? undefined;

    const parsed = deleteVideoSchema.safeParse({ id: idParam, key: keyParam });
    if (!parsed.success || (!parsed.data.id && !parsed.data.key)) {
      return NextResponse.json(
        { error: "Video id or key is required" },
        { status: 400 }
      );
    }

    const db = getDb();
    const { id, key } = parsed.data;

    let targetKey = key ?? null;

    if (id) {
      const [asset] = await db
        .select()
        .from(mediaAssets)
        .where(eq(mediaAssets.id, id))
        .limit(1);

      if (!asset) {
        return NextResponse.json({ error: "Video not found" }, { status: 404 });
      }
      if (user.role !== "admin" && asset.uploadedBy !== user.id) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      targetKey =
        asset.r2Key ||
        extractR2KeyFromUrl(asset.originalUrl) ||
        targetKey;

      await db.delete(mediaAssets).where(eq(mediaAssets.id, id));
    } else if (targetKey) {
      if (user.role !== "admin" && !targetKey.startsWith(`videos/${user.id}/`)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      await db
        .delete(mediaAssets)
        .where(
          user.role === "admin"
            ? eq(mediaAssets.r2Key, targetKey)
            : and(eq(mediaAssets.r2Key, targetKey), eq(mediaAssets.uploadedBy, user.id))
        );
    }

    if (targetKey) {
      await deleteR2Object(targetKey);
    }

    return NextResponse.json({ ok: true, key: targetKey });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (msg === "FORBIDDEN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    console.error("R2 video delete error:", err);
    return NextResponse.json(
      { error: "Failed to delete video" },
      { status: 500 }
    );
  }
}

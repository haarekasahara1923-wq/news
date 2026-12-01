import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import { getDb, subtitles } from "@/db";

const updateSubtitlesSchema = z.object({
  projectId: z.string().uuid(),
  segments: z.array(
    z.object({
      startSec: z.number().nonnegative(),
      endSec: z.number().nonnegative(),
      text: z.string().max(400),
    })
  ),
  burnIn: z.boolean().default(true),
  humanReviewed: z.boolean().default(false),
});

export async function GET(req: Request) {
  try {
    await requireApiUser("admin");
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");
    if (!projectId) {
      return NextResponse.json({ error: "projectId required" }, { status: 400 });
    }
    const db = getDb();
    const [row] = await db
      .select()
      .from(subtitles)
      .where(eq(subtitles.projectId, projectId))
      .limit(1);
    return NextResponse.json({ subtitle: row ?? null });
  } catch {
    return NextResponse.json({ error: "Failed to load subtitles" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const admin = await requireApiUser("admin");
    const body = await req.json();
    const parsed = updateSubtitlesSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid subtitles payload" }, { status: 400 });
    }

    const { projectId, segments, burnIn, humanReviewed } = parsed.data;
    const db = getDb();

    const [existing] = await db
      .select({ id: subtitles.id })
      .from(subtitles)
      .where(eq(subtitles.projectId, projectId))
      .limit(1);

    if (existing) {
      await db
        .update(subtitles)
        .set({
          segments,
          burnIn,
          humanReviewed,
          reviewedBy: humanReviewed ? admin.id : null,
          reviewedAt: humanReviewed ? new Date() : null,
        })
        .where(eq(subtitles.id, existing.id));
    } else {
      await db.insert(subtitles).values({
        projectId,
        segments,
        burnIn,
        humanReviewed,
        reviewedBy: humanReviewed ? admin.id : null,
        reviewedAt: humanReviewed ? new Date() : null,
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "Failed to save subtitles" }, { status: 500 });
  }
}

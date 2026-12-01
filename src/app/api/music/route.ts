import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import { getDb, musicTracks } from "@/db";
import { isAllowedMediaUrl } from "@/lib/cloudinary";

const createMusicSchema = z.object({
  title: z.string().trim().min(2).max(140),
  mood: z.string().trim().max(60).default("news"),
  audioUrl: z.string().url(),
  licenseSource: z
    .string()
    .trim()
    .min(3, "License / source attribution is required")
    .max(200),
  licenseNotes: z.string().max(500).optional().default(""),
});

export async function GET() {
  try {
    await requireApiUser("admin");
    const db = getDb();
    const tracks = await db
      .select()
      .from(musicTracks)
      .orderBy(desc(musicTracks.createdAt));
    return NextResponse.json({ tracks });
  } catch {
    return NextResponse.json({ error: "Failed to load music" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireApiUser("admin");
    const body = await req.json();
    const parsed = createMusicSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid track" },
        { status: 400 }
      );
    }

    if (!isAllowedMediaUrl(parsed.data.audioUrl)) {
      return NextResponse.json(
        { error: "Audio must be uploaded to Cloudinary" },
        { status: 400 }
      );
    }

    const db = getDb();
    const [track] = await db
      .insert(musicTracks)
      .values({
        title: parsed.data.title,
        mood: parsed.data.mood,
        audioUrl: parsed.data.audioUrl,
        licenseSource: parsed.data.licenseSource,
        licenseNotes: parsed.data.licenseNotes,
        uploadedBy: admin.id,
      })
      .returning();

    return NextResponse.json({ track }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "Failed to add music track" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    await requireApiUser("admin");
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
    const db = getDb();
    await db.delete(musicTracks).where(eq(musicTracks.id, id));
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to delete track" }, { status: 500 });
  }
}

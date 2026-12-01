import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import { getDb, subtitles, usageLogs } from "@/db";
import { isAllowedMediaUrl } from "@/lib/cloudinary";
import { getServerEnv } from "@/lib/env";

const transcribeSchema = z.object({
  projectId: z.string().uuid(),
  audioUrl: z.string().url(),
  language: z.enum(["hi", "hinglish", "en"]).default("hi"),
});

export async function POST(req: Request) {
  try {
    const admin = await requireApiUser("admin");
    const body = await req.json();
    const parsed = transcribeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid transcribe request" }, { status: 400 });
    }

    const { projectId, audioUrl, language } = parsed.data;
    if (!isAllowedMediaUrl(audioUrl)) {
      return NextResponse.json(
        { error: "Audio URL must be hosted on our Cloudinary cloud" },
        { status: 400 }
      );
    }

    const env = getServerEnv();
    if (!env.GROQ_API_KEY) {
      return NextResponse.json(
        { error: "GROQ_API_KEY is not configured" },
        { status: 503 }
      );
    }

    // Download audio from Cloudinary (convert to mp3/aac if video URL)
    const audioFetchUrl = audioUrl.includes("/video/upload/")
      ? audioUrl.replace("/video/upload/", "/video/upload/f_mp3,q_auto/")
      : audioUrl;

    const mediaRes = await fetch(audioFetchUrl);
    if (!mediaRes.ok) {
      return NextResponse.json({ error: "Unable to fetch audio" }, { status: 502 });
    }
    const blob = await mediaRes.blob();

    const fd = new FormData();
    fd.append("file", blob, "audio.mp3");
    fd.append("model", env.GROQ_STT_MODEL);
    fd.append("response_format", "verbose_json");
    if (language === "hi") fd.append("language", "hi");
    if (language === "en") fd.append("language", "en");

    const groqRes = await fetch(
      "https://api.groq.com/openai/v1/audio/transcriptions",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${env.GROQ_API_KEY}` },
        body: fd,
      }
    );

    if (!groqRes.ok) {
      const errText = await groqRes.text();
      return NextResponse.json(
        { error: `Groq STT failed: ${errText.slice(0, 120)}` },
        { status: 502 }
      );
    }

    const sttData = (await groqRes.json()) as {
      duration?: number;
      segments?: Array<{ start: number; end: number; text: string }>;
      text?: string;
    };

    const segments = (sttData.segments ?? []).map((s) => ({
      startSec: Number(s.start.toFixed(2)),
      endSec: Number(s.end.toFixed(2)),
      text: s.text.trim(),
    }));

    const db = getDb();
    await db.delete(subtitles).where(eq(subtitles.projectId, projectId));
    const [saved] = await db
      .insert(subtitles)
      .values({
        projectId,
        language,
        segments,
        burnIn: true,
        humanReviewed: false,
      })
      .returning();

    const durationSec = Math.round(sttData.duration ?? 30);
    await db.insert(usageLogs).values({
      userId: admin.id,
      service: "groq_stt",
      modelOrAction: env.GROQ_STT_MODEL,
      units: durationSec,
      estimatedUsd: String(((durationSec / 3600) * 0.111).toFixed(6)),
    });

    return NextResponse.json({ subtitle: saved });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    console.error("Transcribe error:", err);
    return NextResponse.json({ error: "Transcription failed" }, { status: 500 });
  }
}

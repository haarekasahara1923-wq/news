import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { requireApiUser } from "@/lib/auth-guard";
import { auditLogs, getDb, users } from "@/db";
import { getMonthlySpendStatus } from "@/lib/ai/text-engine";
import { getServerEnv } from "@/lib/env";

export async function GET() {
  try {
    await requireApiUser("admin");
    const db = getDb();
    const env = getServerEnv();
    const spend = await getMonthlySpendStatus();

    const logs = await db
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        targetType: auditLogs.targetType,
        targetId: auditLogs.targetId,
        createdAt: auditLogs.createdAt,
        actorName: users.name,
      })
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.actorId, users.id))
      .orderBy(desc(auditLogs.createdAt))
      .limit(40);

    return NextResponse.json({
      spend,
      models: {
        gemini: env.GEMINI_MODEL,
        groqText: env.GROQ_TEXT_MODEL,
        groqStt: env.GROQ_STT_MODEL,
        falImageSharpen: env.FAL_IMAGE_SHARPEN_MODEL,
        falImageUpscale: env.FAL_IMAGE_UPSCALE_MODEL,
        falVideoUpscale: env.FAL_VIDEO_UPSCALE_MODEL,
        falAudioClean: env.FAL_AUDIO_CLEAN_MODEL,
      },
      limits: {
        maxImageMb: env.MAX_IMAGE_MB,
        maxVideoMb: env.MAX_VIDEO_MB,
        maxAudioMb: env.MAX_AUDIO_MB,
        maxPdfMb: env.MAX_PDF_MB,
      },
      auditLogs: logs,
    });
  } catch {
    return NextResponse.json({ error: "Failed to load settings" }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import { getServerEnv } from "@/lib/env";
import { isAllowedMediaUrl } from "@/lib/cloudinary";
import { getMonthlySpendStatus } from "@/lib/ai/text-engine";
import { getDb, usageLogs } from "@/db";

const enhanceSchema = z.object({
  mode: z.enum(["estimate", "run"]),
  task: z.enum(["image_sharpen", "image_upscale", "video_upscale", "audio_clean"]),
  mediaUrl: z.string().url(),
  durationSec: z.number().nonnegative().optional(),
});

function getFalConfig(
  task: z.infer<typeof enhanceSchema>["task"],
  durationSec?: number
) {
  const env = getServerEnv();
  switch (task) {
    case "image_sharpen":
      return { modelId: env.FAL_IMAGE_SHARPEN_MODEL, estimatedUsd: 0.04 };
    case "image_upscale":
      return { modelId: env.FAL_IMAGE_UPSCALE_MODEL, estimatedUsd: 0.06 };
    case "video_upscale":
      return {
        modelId: env.FAL_VIDEO_UPSCALE_MODEL,
        estimatedUsd: Number((Math.max(5, durationSec ?? 10) * 0.02).toFixed(2)),
      };
    case "audio_clean":
      return { modelId: env.FAL_AUDIO_CLEAN_MODEL, estimatedUsd: 0.02 };
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireApiUser("admin");
    const body = await req.json();
    const parsed = enhanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid enhance request" }, { status: 400 });
    }

    const { mode, task, mediaUrl, durationSec } = parsed.data;
    if (!isAllowedMediaUrl(mediaUrl)) {
      return NextResponse.json(
        { error: "Media URL must be hosted on our Cloudinary cloud" },
        { status: 400 }
      );
    }

    if (task === "video_upscale" && (durationSec ?? 0) > 60) {
      return NextResponse.json(
        { error: "Trim video to 60s or less before HD Video Upscale" },
        { status: 400 }
      );
    }

    const { modelId, estimatedUsd } = getFalConfig(task, durationSec);

    if (mode === "estimate") {
      return NextResponse.json({
        modelId,
        estimatedUsd,
        faithfulMode: true,
        faceEnhancement: false,
      });
    }

    const spend = await getMonthlySpendStatus();
    if (spend.hardStop) {
      return NextResponse.json(
        { error: `Monthly budget cap ($${spend.budgetUsd}) reached.` },
        { status: 402 }
      );
    }

    const env = getServerEnv();
    if (!env.FAL_KEY) {
      return NextResponse.json(
        { error: "FAL_KEY is not configured" },
        { status: 503 }
      );
    }

    // Strict faithful/precision input: explicitly disable face enhancement
    const inputPayload =
      task === "audio_clean"
        ? { audio_url: mediaUrl }
        : task === "video_upscale"
          ? { video_url: mediaUrl, face_enhancement: false }
          : { image_url: mediaUrl, face_enhancement: false };

    const falRes = await fetch(`https://queue.fal.run/${modelId}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Key ${env.FAL_KEY}`,
      },
      body: JSON.stringify(inputPayload),
    });

    if (!falRes.ok) {
      const errTxt = await falRes.text();
      return NextResponse.json(
        { error: `fal.ai queue error: ${errTxt.slice(0, 120)}` },
        { status: 502 }
      );
    }

    const queueData = (await falRes.json()) as {
      request_id: string;
      status_url: string;
      response_url: string;
    };

    const db = getDb();
    await db.insert(usageLogs).values({
      userId: admin.id,
      service: "fal",
      modelOrAction: modelId,
      units: 1,
      estimatedUsd: String(estimatedUsd.toFixed(6)),
    });

    return NextResponse.json({
      requestId: queueData.request_id,
      statusUrl: queueData.status_url,
      responseUrl: queueData.response_url,
      modelId,
      estimatedUsd,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "HD Enhance failed" }, { status: 500 });
  }
}

export async function GET(req: Request) {
  try {
    await requireApiUser("admin");
    const { searchParams } = new URL(req.url);
    const statusUrl = searchParams.get("statusUrl");
    const responseUrl = searchParams.get("responseUrl");
    if (!statusUrl || !statusUrl.startsWith("https://queue.fal.run/")) {
      return NextResponse.json({ error: "Invalid statusUrl" }, { status: 400 });
    }

    const env = getServerEnv();
    const res = await fetch(statusUrl, {
      headers: { Authorization: `Key ${env.FAL_KEY}` },
    });
    const st = (await res.json()) as { status: string };

    if (st.status === "COMPLETED" && responseUrl?.startsWith("https://queue.fal.run/")) {
      const outRes = await fetch(responseUrl, {
        headers: { Authorization: `Key ${env.FAL_KEY}` },
      });
      const outJson = (await outRes.json()) as {
        image?: { url: string };
        video?: { url: string };
        audio?: { url: string };
      };
      const outputUrl =
        outJson.image?.url || outJson.video?.url || outJson.audio?.url || null;
      return NextResponse.json({ status: "COMPLETED", outputUrl });
    }

    return NextResponse.json({ status: st.status ?? "IN_QUEUE", outputUrl: null });
  } catch {
    return NextResponse.json({ error: "Failed to poll enhance job" }, { status: 500 });
  }
}

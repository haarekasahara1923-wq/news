import { NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import { brandSettings, brandSnapshots, getDb, renderJobs } from "@/db";
import { startSandboxRender } from "@/lib/render/render-service";

const batchSchema = z.object({
  projectId: z.string().uuid(),
  videoProps: z.record(z.string(), z.unknown()),
  flyerProps: z.record(z.string(), z.unknown()),
  thumbProps: z.record(z.string(), z.unknown()),
});

export async function POST(req: Request) {
  try {
    const admin = await requireApiUser("admin");
    const body = await req.json();
    const parsed = batchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid batch payload" }, { status: 400 });
    }

    const { projectId, videoProps, flyerProps, thumbProps } = parsed.data;
    const db = getDb();

    const [brand] = await db.select().from(brandSettings).limit(1);
    let brandSnapshotId: string | null = null;
    if (brand) {
      const [snap] = await db
        .insert(brandSnapshots)
        .values({
          brandSettingId: brand.id,
          snapshotJson: brand as unknown as Record<string, unknown>,
        })
        .returning({ id: brandSnapshots.id });
      brandSnapshotId = snap.id;
    }

    const targets = [
      {
        compositionId: "GoonjVideoProject",
        kind: "video",
        aspectRatio: "9:16",
        format: "mp4",
        inputProps: { ...videoProps, aspectRatio: "9:16" },
      },
      {
        compositionId: "GoonjVideoProject",
        kind: "video",
        aspectRatio: "16:9",
        format: "mp4",
        inputProps: { ...videoProps, aspectRatio: "16:9" },
      },
      {
        compositionId: "GoonjVideoProject",
        kind: "video",
        aspectRatio: "1:1",
        format: "mp4",
        inputProps: { ...videoProps, aspectRatio: "1:1" },
      },
      {
        compositionId: "GoonjFlyer",
        kind: "flyer",
        aspectRatio: "1:1",
        format: "png",
        inputProps: { ...flyerProps, aspectRatio: "1:1" },
      },
      {
        compositionId: "GoonjFlyer",
        kind: "flyer",
        aspectRatio: "4:5",
        format: "png",
        inputProps: { ...flyerProps, aspectRatio: "4:5" },
      },
      {
        compositionId: "GoonjFlyer",
        kind: "flyer",
        aspectRatio: "9:16",
        format: "png",
        inputProps: { ...flyerProps, aspectRatio: "9:16" },
      },
      {
        compositionId: "GoonjYtThumb",
        kind: "thumbnail",
        aspectRatio: "16:9",
        format: "png",
        inputProps: thumbProps,
      },
    ];

    const batchStamp = Date.now();
    const createdJobs = [];
    for (const t of targets) {
      const idempotencyKey = crypto
        .createHash("sha256")
        .update(`${projectId}-${t.compositionId}-${t.aspectRatio}-${batchStamp}`)
        .digest("hex");

      const [job] = await db
        .insert(renderJobs)
        .values({
          projectId,
          createdBy: admin.id,
          brandSnapshotId,
          compositionId: t.compositionId,
          kind: t.kind,
          aspectRatio: t.aspectRatio,
          format: t.format,
          idempotencyKey,
          status: "queued",
          progress: 0,
          inputPropsJson: t.inputProps,
        })
        .returning();

      createdJobs.push(job);
      // Trigger each render asynchronously without blocking the batch response
      void startSandboxRender(job.id).catch((err) => {
        console.error(`Batch job ${job.id} error:`, err);
      });
    }

    return NextResponse.json({ ok: true, count: createdJobs.length, jobs: createdJobs }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "Batch render failed" }, { status: 500 });
  }
}

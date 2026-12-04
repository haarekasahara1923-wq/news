import { NextResponse } from "next/server";
import crypto from "crypto";
import { desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import {
  brandSettings,
  brandSnapshots,
  getDb,
  renderExports,
  renderJobs,
} from "@/db";
import { getRedis } from "@/lib/redis";
import {
  reconcileStuckRenderJobs,
  startSandboxRender,
} from "@/lib/render/render-service";

const createRenderSchema = z.object({
  projectId: z.string().uuid().optional(),
  compositionId: z.enum([
    "GoonjVideoV1",
    "GoonjFlyer",
    "GoonjVideoProject",
    "GoonjYtThumb",
    "EditorComposition",
  ]),
  kind: z.enum(["video", "flyer", "thumbnail"]),
  aspectRatio: z.enum(["9:16", "16:9", "1:1", "4:5"]),
  format: z.enum(["mp4", "png", "jpg"]).default("png"),
  idempotencyKey: z.string().min(8).max(128).optional(),
  inputProps: z.record(z.string(), z.unknown()),
});

export async function GET() {
  try {
    await requireApiUser("admin");
    await reconcileStuckRenderJobs().catch(() => 0);
    const db = getDb();
    const jobs = await db
      .select()
      .from(renderJobs)
      .orderBy(desc(renderJobs.createdAt))
      .limit(30);

    const jobIds = jobs.map((j) => j.id);
    const exportsList =
      jobIds.length > 0
        ? await db
            .select()
            .from(renderExports)
            .where(inArray(renderExports.renderJobId, jobIds))
        : [];

    const exportsByJob = new Map(exportsList.map((e) => [e.renderJobId, e]));
    return NextResponse.json({
      jobs: jobs.map((j) => ({
        ...j,
        export: exportsByJob.get(j.id) ?? null,
      })),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "Failed to load render jobs" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireApiUser("admin");
    const body = await req.json();
    const parsed = createRenderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid render payload" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const idempotencyKey =
      data.idempotencyKey ??
      crypto
        .createHash("sha256")
        .update(
          JSON.stringify({
            compositionId: data.compositionId,
            aspectRatio: data.aspectRatio,
            format: data.format,
            inputProps: data.inputProps,
            bucket: Math.floor(Date.now() / 10000), // 10s duplicate-click guard
          })
        )
        .digest("hex");

    const redis = getRedis();
    if (redis) {
      const locked = await redis.set(`render:lock:${idempotencyKey}`, "1", {
        nx: true,
        ex: 15,
      });
      if (!locked) {
        return NextResponse.json(
          { error: "Duplicate render request ignored" },
          { status: 409 }
        );
      }
    }

    const db = getDb();
    const [existing] = await db
      .select()
      .from(renderJobs)
      .where(eq(renderJobs.idempotencyKey, idempotencyKey))
      .limit(1);

    if (existing) {
      return NextResponse.json({ job: existing, deduplicated: true });
    }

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

    const [job] = await db
      .insert(renderJobs)
      .values({
        projectId: data.projectId ?? null,
        createdBy: admin.id,
        brandSnapshotId,
        compositionId: data.compositionId,
        kind: data.kind,
        aspectRatio: data.aspectRatio,
        format: data.format,
        idempotencyKey,
        status: "queued",
        progress: 0,
        inputPropsJson: data.inputProps,
      })
      .returning();

    // Start Sandbox render (detached for video, fast still for flyer)
    await startSandboxRender(job.id);

    const [updated] = await db
      .select()
      .from(renderJobs)
      .where(eq(renderJobs.id, job.id))
      .limit(1);

    return NextResponse.json({ job: updated ?? job }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    console.error("Render start error:", err);
    return NextResponse.json(
      { error: msg || "Failed to start render" },
      { status: 500 }
    );
  }
}

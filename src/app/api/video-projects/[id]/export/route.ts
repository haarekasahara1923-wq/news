import { after, NextResponse } from "next/server";
import crypto from "crypto";
import { eq } from "drizzle-orm";
import { requireApiUser } from "@/lib/auth-guard";
import {
  auditLogs,
  getDb,
  projects,
  renderJobs,
  safetyReviews,
  videoExports,
  videoProjects,
} from "@/db";
import { canExportDesignForSafety } from "@/lib/design-engine/safety";
import { exportQualitySchema } from "@/lib/render/quality";
import { goonjVideoProjectSchema } from "@/lib/video-timeline/types";

function authErrorResponse(error: unknown) {
  const message = error instanceof Error ? error.message : "Failed";
  if (message === "UNAUTHORIZED") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (message === "FORBIDDEN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json({ error: message }, { status: 500 });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireApiUser("admin");
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const qualityParsed = exportQualitySchema.safeParse(
      (body as { quality?: unknown })?.quality
    );
    const exportQuality = qualityParsed.success ? qualityParsed.data : "720p";
    const db = getDb();

    const [videoProject] = await db
      .select()
      .from(videoProjects)
      .where(eq(videoProjects.id, id))
      .limit(1);

    if (!videoProject) {
      return NextResponse.json(
        { error: "Video project not found" },
        { status: 404 }
      );
    }

    const parsed = goonjVideoProjectSchema.safeParse(videoProject.json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid video project JSON" },
        { status: 400 }
      );
    }

    if (videoProject.legacyProjectId) {
      const [project] = await db
        .select({ safetyApproved: projects.safetyApproved })
        .from(projects)
        .where(eq(projects.id, videoProject.legacyProjectId))
        .limit(1);

      const [review] = await db
        .select({
          hasHardBlock: safetyReviews.hasHardBlock,
          adminConsent: safetyReviews.adminConsent,
        })
        .from(safetyReviews)
        .where(eq(safetyReviews.projectId, videoProject.legacyProjectId))
        .limit(1);

      const safetyGate = canExportDesignForSafety({
        hasHardBlock: review?.hasHardBlock,
        adminConsent: review?.adminConsent,
        safetyApproved: project?.safetyApproved,
      });

      if (!safetyGate.allowed) {
        return NextResponse.json(
          { error: safetyGate.reason, safetyBlocked: true },
          { status: 403 }
        );
      }
    }

    const idempotencyKey = `vp-${id}-${crypto.randomBytes(6).toString("hex")}`;
    const [job] = await db
      .insert(renderJobs)
      .values({
        projectId: videoProject.legacyProjectId ?? null,
        createdBy: admin.id,
        compositionId: "EditorComposition",
        kind: "video",
        aspectRatio: parsed.data.meta.ratio,
        format: "mp4",
        idempotencyKey,
        status: "queued",
        progress: 5,
        inputPropsJson: {
          project: parsed.data,
          useProxyMedia: false,
          exportQuality,
        } as unknown as Record<string, unknown>,
      })
      .returning();

    const [exportRecord] = await db
      .insert(videoExports)
      .values({
        videoProjectId: id,
        renderJobId: job.id,
        ratio: parsed.data.meta.ratio,
        durationSec: String(parsed.data.meta.durationSec),
      })
      .returning();

    await db.insert(auditLogs).values({
      actorId: admin.id,
      action: "video_timeline_render_queued",
      targetType: "video_project",
      targetId: id,
      metadata: {
        renderJobId: job.id,
        exportId: exportRecord.id,
        ratio: parsed.data.meta.ratio,
        quality: exportQuality,
      },
    });

    // Kick off Vercel Sandbox render in background via Next.js after() so the 201 returns immediately
    after(async () => {
      try {
        const { startSandboxRender } = await import("@/lib/render/render-service");
        await startSandboxRender(job.id);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Sandbox render kickoff failed";
        console.error("Timeline render kickoff error:", err);
        try {
          await db
            .update(renderJobs)
            .set({
              status: "failed",
              errorMessage: msg,
              finishedAt: new Date(),
              updatedAt: new Date(),
            })
            .where(eq(renderJobs.id, job.id));
        } catch (dbErr) {
          console.error("Failed to record render kickoff error:", dbErr);
        }
      }
    });

    return NextResponse.json(
      { job, exportRecord },
      { status: 201 }
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}

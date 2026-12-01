import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import { getDb, renderExports, renderJobs } from "@/db";
import {
  pollAndUpdateRenderJob,
  startSandboxRender,
} from "@/lib/render/render-service";

const actionSchema = z.object({
  action: z.enum(["cancel", "retry"]),
});

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ jobId: string }> }
) {
  try {
    await requireApiUser("admin");
    const { jobId } = await params;
    const job = await pollAndUpdateRenderJob(jobId);
    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }
    const db = getDb();
    const [exp] = await db
      .select()
      .from(renderExports)
      .where(eq(renderExports.renderJobId, job.id))
      .limit(1);

    return NextResponse.json({ job, export: exp ?? null });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "Failed to poll job" }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ jobId: string }> }
) {
  try {
    await requireApiUser("admin");
    const { jobId } = await params;
    const body = await req.json();
    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }

    const db = getDb();
    const [job] = await db
      .select()
      .from(renderJobs)
      .where(eq(renderJobs.id, jobId))
      .limit(1);

    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    if (parsed.data.action === "cancel") {
      await db
        .update(renderJobs)
        .set({
          status: "cancelled",
          finishedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(renderJobs.id, jobId));
      return NextResponse.json({ ok: true });
    }

    // Retry
    await db
      .update(renderJobs)
      .set({
        status: "queued",
        progress: 0,
        errorMessage: null,
        finishedAt: null,
        updatedAt: new Date(),
      })
      .where(eq(renderJobs.id, jobId));

    await startSandboxRender(jobId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "Failed to update render job" }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { and, inArray, lt, eq } from "drizzle-orm";
import { del } from "@vercel/blob";
import { getDb, renderJobs } from "@/db";
import { pollAndUpdateRenderJob } from "@/lib/render/render-service";
import { requireApiUser } from "@/lib/auth-guard";

export async function GET(req: Request) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  const isCron = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`);
  if (!isCron) {
    try {
      await requireApiUser("admin");
    } catch {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const db = getDb();
  const staleCutoff = new Date(Date.now() - 15 * 60 * 1000);

  const stuckJobs = await db
    .select()
    .from(renderJobs)
    .where(
      and(
        inArray(renderJobs.status, ["queued", "rendering", "uploading"]),
        lt(renderJobs.updatedAt, staleCutoff)
      )
    );

  let reconciled = 0;
  for (const job of stuckJobs) {
    if (job.status === "rendering" && job.sandboxId && job.renderId) {
      await pollAndUpdateRenderJob(job.id);
    } else {
      if (job.blobUrl && process.env.BLOB_READ_WRITE_TOKEN) {
        try {
          await del(job.blobUrl, { token: process.env.BLOB_READ_WRITE_TOKEN });
        } catch {
          // ignore cleanup failure
        }
      }
      await db
        .update(renderJobs)
        .set({
          status: "failed",
          errorMessage: "Reconciled: job timed out",
          blobUrl: null,
          finishedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(renderJobs.id, job.id));
    }
    reconciled += 1;
  }

  return NextResponse.json({ ok: true, reconciled });
}

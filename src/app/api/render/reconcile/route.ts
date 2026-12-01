import { NextResponse } from "next/server";
import { reconcileStuckRenderJobs } from "@/lib/render/render-service";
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

  const reconciled = await reconcileStuckRenderJobs();
  return NextResponse.json({ ok: true, reconciled });
}

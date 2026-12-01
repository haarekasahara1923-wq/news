import { NextResponse } from "next/server";
import { desc, eq, isNull } from "drizzle-orm";
import { requireApiUser } from "@/lib/auth-guard";
import { getDb, projects, renderExports, renderJobs } from "@/db";

export async function GET(req: Request) {
  try {
    await requireApiUser("admin");
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") ?? "").trim().toLowerCase();
    const db = getDb();

    const rows = await db
      .select({
        exportId: renderExports.id,
        fileName: renderExports.fileName,
        format: renderExports.format,
        downloadUrl: renderExports.downloadUrl,
        width: renderExports.width,
        height: renderExports.height,
        createdAt: renderExports.createdAt,
        projectId: projects.id,
        projectTitle: projects.title,
        aspectRatio: renderJobs.aspectRatio,
        kind: renderJobs.kind,
      })
      .from(renderExports)
      .leftJoin(renderJobs, eq(renderExports.renderJobId, renderJobs.id))
      .leftJoin(projects, eq(renderExports.projectId, projects.id))
      .where(isNull(projects.deletedAt))
      .orderBy(desc(renderExports.createdAt))
      .limit(100);

    const filtered = q
      ? rows.filter(
          (r) =>
            r.fileName.toLowerCase().includes(q) ||
            (r.projectTitle ?? "").toLowerCase().includes(q)
        )
      : rows;

    return NextResponse.json({ items: filtered });
  } catch {
    return NextResponse.json({ error: "Failed to load archive" }, { status: 500 });
  }
}

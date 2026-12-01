import { NextResponse } from "next/server";
import { desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import {
  getDb,
  mediaAssets,
  newsSubmissions,
  projects,
  scenes,
} from "@/db";

const createProjectSchema = z.object({
  submissionId: z.string().uuid().optional(),
  duplicateProjectId: z.string().uuid().optional(),
  title: z.string().trim().min(1).max(240).optional(),
});

function makeSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || `project-${Date.now()}`
  );
}

export async function GET() {
  try {
    await requireApiUser("admin");
    const db = getDb();
    const rows = await db
      .select()
      .from(projects)
      .where(isNull(projects.deletedAt))
      .orderBy(desc(projects.updatedAt))
      .limit(50);
    return NextResponse.json({ projects: rows });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "Failed to load projects" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireApiUser("admin");
    const body = await req.json();
    const parsed = createProjectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const db = getDb();
    const { submissionId, duplicateProjectId, title } = parsed.data;

    if (duplicateProjectId) {
      const [src] = await db
        .select()
        .from(projects)
        .where(eq(projects.id, duplicateProjectId))
        .limit(1);
      if (!src) {
        return NextResponse.json({ error: "Source project not found" }, { status: 404 });
      }
      const newTitle = `${src.title} (Copy)`;
      const [dup] = await db
        .insert(projects)
        .values({
          submissionId: src.submissionId,
          createdBy: admin.id,
          title: newTitle,
          slug: makeSlug(newTitle),
          language: src.language,
          tone: src.tone,
          textData: src.textData,
        })
        .returning();

      const srcScenes = await db
        .select()
        .from(scenes)
        .where(eq(scenes.projectId, src.id));

      if (srcScenes.length > 0) {
        await db.insert(scenes).values(
          srcScenes.map((s) => ({
            projectId: dup.id,
            orderIndex: s.orderIndex,
            mediaAssetId: s.mediaAssetId,
            trimStartSec: s.trimStartSec,
            trimEndSec: s.trimEndSec,
            durationSec: s.durationSec,
            photoHoldSec: s.photoHoldSec,
            kenBurnsPreset: s.kenBurnsPreset,
            transition: s.transition,
            caption: s.caption,
            fitMode: s.fitMode,
            originalVolume: s.originalVolume,
            mediaLabel: s.mediaLabel,
          }))
        );
      }
      return NextResponse.json({ project: dup }, { status: 201 });
    }

    let projectTitle = title || "Untitled News Project";
    let initialTextData: Record<string, unknown> = {
      templateCode: "V1",
      aspectRatio: "9:16",
      headline: projectTitle,
      tickerText: "ताज़ा और विश्वसनीय ख़बरों के लिए गूंज न्यूज़ से जुड़ें",
    };

    let mediaRows: Array<typeof mediaAssets.$inferSelect> = [];

    if (submissionId) {
      const [sub] = await db
        .select()
        .from(newsSubmissions)
        .where(eq(newsSubmissions.id, submissionId))
        .limit(1);
      if (sub) {
        projectTitle = sub.headline;
        initialTextData = {
          ...initialTextData,
          headline: sub.headline,
          location: sub.location || "",
          whatFact: sub.whatFact || "",
          whereFact: sub.whereFact || "",
          whenFact: sub.whenFact || "",
          whoFact: sub.whoFact || "",
          details: sub.details || "",
        };
        mediaRows = await db
          .select()
          .from(mediaAssets)
          .where(eq(mediaAssets.submissionId, sub.id));
      }
    }

    const [created] = await db
      .insert(projects)
      .values({
        submissionId: submissionId ?? null,
        createdBy: admin.id,
        title: projectTitle,
        slug: makeSlug(projectTitle),
        textData: initialTextData,
      })
      .returning();

    const visualMedia = mediaRows.filter(
      (m) => m.kind === "image" || m.kind === "video"
    );
    if (visualMedia.length > 0) {
      await db.insert(scenes).values(
        visualMedia.map((m, idx) => ({
          projectId: created.id,
          orderIndex: idx,
          mediaAssetId: m.id,
          durationSec: m.kind === "video" && m.durationSec ? m.durationSec : "5",
          fitMode: "fit",
        }))
      );
    }

    return NextResponse.json({ project: created }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    console.error("Create project error:", err);
    return NextResponse.json({ error: "Failed to create project" }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import {
  brandSettings,
  getDb,
  mediaAssets,
  projects,
  renderExports,
  renderJobs,
  scenes,
} from "@/db";

const scenePatchSchema = z.object({
  id: z.string().optional(),
  mediaAssetId: z.string().uuid().nullable().optional(),
  kind: z.enum(["image", "video"]).optional(),
  url: z.string().url().optional(),
  durationSec: z.number().min(1).max(300).default(5),
  trimStartSec: z.number().min(0).default(0),
  kenBurnsPreset: z
    .enum(["zoom_in", "zoom_out", "pan_left", "none"])
    .default("zoom_in"),
  transition: z.enum(["fade", "slide", "none"]).default("fade"),
  caption: z.string().max(300).default(""),
  fitMode: z.enum(["fit", "fill"]).default("fit"),
  originalVolume: z.number().min(0).max(1).default(0.8),
  mediaLabel: z.enum(["none", "file_photo", "symbolic"]).default("none"),
});

const patchProjectSchema = z.object({
  title: z.string().trim().min(1).max(240).optional(),
  activeStep: z.number().int().min(1).max(8).optional(),
  language: z.enum(["hi", "hinglish", "en"]).optional(),
  tone: z.enum(["serious", "neutral", "energetic"]).optional(),
  textData: z.record(z.string(), z.unknown()).optional(),
  blurKeyframes: z.array(z.record(z.string(), z.unknown())).optional(),
  safetyApproved: z.boolean().optional(),
  scenes: z.array(scenePatchSchema).optional(),
});

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ projectId: string }> }
) {
  try {
    await requireApiUser("admin");
    const { projectId } = await params;
    const db = getDb();

    const [project] = await db
      .select()
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const sceneRows = await db
      .select({
        id: scenes.id,
        orderIndex: scenes.orderIndex,
        mediaAssetId: scenes.mediaAssetId,
        trimStartSec: scenes.trimStartSec,
        durationSec: scenes.durationSec,
        kenBurnsPreset: scenes.kenBurnsPreset,
        transition: scenes.transition,
        caption: scenes.caption,
        fitMode: scenes.fitMode,
        originalVolume: scenes.originalVolume,
        mediaLabel: scenes.mediaLabel,
        kind: mediaAssets.kind,
        originalUrl: mediaAssets.originalUrl,
        playbackUrl: mediaAssets.playbackUrl,
        fileName: mediaAssets.fileName,
      })
      .from(scenes)
      .leftJoin(mediaAssets, eq(scenes.mediaAssetId, mediaAssets.id))
      .where(eq(scenes.projectId, projectId))
      .orderBy(asc(scenes.orderIndex));

    const jobs = await db
      .select()
      .from(renderJobs)
      .where(eq(renderJobs.projectId, projectId))
      .orderBy(desc(renderJobs.createdAt))
      .limit(20);

    const jobIds = jobs.map((j) => j.id);
    const exportsList =
      jobIds.length > 0
        ? await db
            .select()
            .from(renderExports)
            .where(inArray(renderExports.renderJobId, jobIds))
        : [];
    const expMap = new Map(exportsList.map((e) => [e.renderJobId, e]));

    const [brand] = await db.select().from(brandSettings).limit(1);

    return NextResponse.json({
      project,
      scenes: sceneRows,
      renderJobs: jobs.map((j) => ({ ...j, export: expMap.get(j.id) ?? null })),
      brand: brand ?? null,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "Failed to load project" }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ projectId: string }> }
) {
  try {
    const admin = await requireApiUser("admin");
    const { projectId } = await params;
    const body = await req.json();
    const parsed = patchProjectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid project update" },
        { status: 400 }
      );
    }

    const db = getDb();
    const data = parsed.data;

    await db
      .update(projects)
      .set({
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.activeStep !== undefined ? { activeStep: data.activeStep } : {}),
        ...(data.language !== undefined ? { language: data.language } : {}),
        ...(data.tone !== undefined ? { tone: data.tone } : {}),
        ...(data.textData !== undefined ? { textData: data.textData } : {}),
        ...(data.blurKeyframes !== undefined
          ? { blurKeyframes: data.blurKeyframes }
          : {}),
        ...(data.safetyApproved !== undefined
          ? { safetyApproved: data.safetyApproved }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(projects.id, projectId));

    if (data.scenes) {
      await db.delete(scenes).where(eq(scenes.projectId, projectId));
      if (data.scenes.length > 0) {
        const resolvedRows = [];
        for (let idx = 0; idx < data.scenes.length; idx++) {
          const s = data.scenes[idx];
          let assetId = s.mediaAssetId ?? null;
          if (!assetId && s.url) {
            const [insertedAsset] = await db
              .insert(mediaAssets)
              .values({
                uploadedBy: admin.id,
                kind: s.kind ?? "image",
                fileName: `scene-${idx + 1}`,
                cloudinaryPublicId: `external/${Date.now()}-${idx}`,
                originalUrl: s.url,
                playbackUrl: s.url,
              })
              .returning({ id: mediaAssets.id });
            assetId = insertedAsset.id;
          }
          resolvedRows.push({
            projectId,
            orderIndex: idx,
            mediaAssetId: assetId,
            trimStartSec: String(s.trimStartSec),
            durationSec: String(s.durationSec),
            kenBurnsPreset: s.kenBurnsPreset,
            transition: s.transition,
            caption: s.caption,
            fitMode: s.fitMode,
            originalVolume: String(s.originalVolume),
            mediaLabel: s.mediaLabel,
          });
        }
        await db.insert(scenes).values(resolvedRows);
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    console.error("Patch project error:", err);
    return NextResponse.json({ error: "Failed to save project" }, { status: 500 });
  }
}

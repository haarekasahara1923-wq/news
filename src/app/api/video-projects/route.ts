import { NextResponse } from "next/server";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import {
  brandSettings,
  brandSnapshots,
  getDb,
  mediaAssets,
  projects,
  scenes,
  videoProjectVersions,
  videoProjects,
} from "@/db";
import {
  goonjVideoProjectSchema,
  videoRatioSchema,
} from "@/lib/video-timeline/types";
import {
  buildStarterVideoProject,
  migrateLegacyProjectToTimeline,
} from "@/lib/video-timeline/presets";

const createVideoProjectSchema = z.object({
  legacyProjectId: z.string().uuid().optional(),
  newsId: z.string().uuid().optional(),
  templateId: z.string().max(64).default("V1"),
  ratio: videoRatioSchema.default("9:16"),
  blank: z.boolean().default(false),
  json: goonjVideoProjectSchema.optional(),
});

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

export async function GET(req: Request) {
  try {
    const admin = await requireApiUser("admin");
    const { searchParams } = new URL(req.url);
    const legacyProjectId = searchParams.get("legacyProjectId");
    const mine = searchParams.get("mine") === "1";
    const rawLimit = Number(searchParams.get("limit") ?? "50");
    const limit = Number.isFinite(rawLimit)
      ? Math.max(1, Math.min(50, Math.round(rawLimit)))
      : 50;
    const db = getDb();

    const rows = legacyProjectId
      ? await db
          .select()
          .from(videoProjects)
          .where(eq(videoProjects.legacyProjectId, legacyProjectId))
          .orderBy(desc(videoProjects.updatedAt))
      : mine
        ? await db
            .select()
            .from(videoProjects)
            .where(eq(videoProjects.createdBy, admin.id))
            .orderBy(desc(videoProjects.updatedAt))
            .limit(limit)
        : await db
            .select()
            .from(videoProjects)
            .orderBy(desc(videoProjects.updatedAt))
            .limit(limit);

    return NextResponse.json({ videoProjects: rows });
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireApiUser("admin");
    const body = await req.json();
    const parsed = createVideoProjectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const db = getDb();
    const { legacyProjectId, newsId, templateId, ratio, blank } = parsed.data;

    const [brand] = await db.select().from(brandSettings).limit(1);
    let brandSnapshotId: string | null = null;
    if (brand) {
      const [snap] = await db
        .insert(brandSnapshots)
        .values({
          brandSettingId: brand.id,
          snapshotJson: {
            channelName: brand.channelName,
            tagline: brand.tagline,
            logoLightUrl: brand.logoLightUrl,
            primaryColor: brand.primaryColor,
            accentColor: brand.accentColor,
          },
        })
        .returning({ id: brandSnapshots.id });
      brandSnapshotId = snap?.id ?? null;
    }

    let projectJson = parsed.data.json;
    if (!projectJson && legacyProjectId && !blank) {
      const [legacyProj] = await db
        .select()
        .from(projects)
        .where(eq(projects.id, legacyProjectId))
        .limit(1);

      if (legacyProj) {
        const sceneRows = await db
          .select({
            id: scenes.id,
            durationSec: scenes.durationSec,
            trimStartSec: scenes.trimStartSec,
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
          .where(eq(scenes.projectId, legacyProjectId))
          .orderBy(asc(scenes.orderIndex));

        const proxyWidth = Number(
          process.env.NEXT_PUBLIC_VIDEO_PROXY_WIDTH ?? "720"
        );
        projectJson = migrateLegacyProjectToTimeline({
          project: legacyProj,
          scenes: sceneRows,
          proxyWidth: Number.isFinite(proxyWidth) ? proxyWidth : 720,
        });
      }
    }

    if (!projectJson) {
      projectJson = buildStarterVideoProject({
        templateId,
        ratio,
        channelName: brand?.channelName,
        logoUrl: brand?.logoLightUrl ?? "",
      });
      if (blank) {
        projectJson = {
          ...projectJson,
          meta: {
            ...projectJson.meta,
            title: "Untitled Video",
            durationSec: 1,
            tickerText: "",
            location: "",
          },
          clips: [],
        };
      }
    }

    projectJson.meta.brandSnapshotId = brandSnapshotId;

    const [created] = await db
      .insert(videoProjects)
      .values({
        legacyProjectId: legacyProjectId ?? null,
        newsId: newsId ?? null,
        templateId: projectJson.meta.templateId,
        ratio: projectJson.meta.ratio,
        json: projectJson as unknown as Record<string, unknown>,
        brandSnapshotId,
        status: "draft",
        createdBy: admin.id,
      })
      .returning();

    await db.insert(videoProjectVersions).values({
      videoProjectId: created.id,
      version: 1,
      json: projectJson as unknown as Record<string, unknown>,
      createdBy: admin.id,
    });

    return NextResponse.json({ videoProject: created }, { status: 201 });
  } catch (error) {
    return authErrorResponse(error);
  }
}

const bulkDeleteVideoSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(100),
});

export async function DELETE(req: Request) {
  try {
    await requireApiUser("admin");
    const body = await req.json();
    const parsed = bulkDeleteVideoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Provide at least one video project id" },
        { status: 400 }
      );
    }
    const db = getDb();
    await db
      .delete(videoProjects)
      .where(inArray(videoProjects.id, parsed.data.ids));
    return NextResponse.json({ deletedIds: parsed.data.ids });
  } catch (error) {
    return authErrorResponse(error);
  }
}

import { NextResponse } from "next/server";
import { desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import {
  brandSettings,
  brandSnapshots,
  designVersions,
  designs,
  getDb,
  mediaAssets,
  projects,
  scenes,
} from "@/db";
import {
  createStarterDesign,
  designRatioSchema,
  designTypeSchema,
  goonjDesignSchema,
} from "@/lib/design-engine/types";

const createDesignSchema = z.object({
  projectId: z.string().uuid().optional(),
  newsId: z.string().uuid().optional(),
  type: designTypeSchema.default("flyer"),
  ratio: designRatioSchema.default("1:1"),
  templateId: z.string().max(64).optional(),
  json: goonjDesignSchema.optional(),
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
    await requireApiUser("admin");
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");
    const db = getDb();

    const rows = projectId
      ? await db
          .select()
          .from(designs)
          .where(eq(designs.projectId, projectId))
          .orderBy(desc(designs.updatedAt))
      : await db.select().from(designs).orderBy(desc(designs.updatedAt)).limit(30);

    return NextResponse.json({ designs: rows });
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireApiUser("admin");
    const body = await req.json();
    const parsed = createDesignSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid design payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const db = getDb();
    const { projectId, newsId, type, ratio, templateId } = parsed.data;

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
            logoDarkUrl: brand.logoDarkUrl,
            watermarkUrl: brand.watermarkUrl,
            primaryColor: brand.primaryColor,
            accentColor: brand.accentColor,
            fontFamily: brand.fontFamily,
          },
        })
        .returning({ id: brandSnapshots.id });
      brandSnapshotId = snap?.id ?? null;
    }

    let designJson = parsed.data.json;
    if (!designJson) {
      let headline: string | undefined;
      let location: string | undefined;
      let reporter: string | undefined;
      let imageUrl: string | undefined;

      if (projectId) {
        const [project] = await db
          .select()
          .from(projects)
          .where(eq(projects.id, projectId))
          .limit(1);
        if (project) {
          const textData = (project.textData ?? {}) as Record<string, unknown>;
          headline =
            (typeof textData.headline === "string" && textData.headline) ||
            project.title;
          location =
            typeof textData.location === "string" ? textData.location : undefined;
          reporter =
            typeof textData.reporterName === "string"
              ? textData.reporterName
              : undefined;

          const [firstImage] = await db
            .select({
              originalUrl: mediaAssets.originalUrl,
              playbackUrl: mediaAssets.playbackUrl,
            })
            .from(scenes)
            .innerJoin(mediaAssets, eq(scenes.mediaAssetId, mediaAssets.id))
            .where(eq(scenes.projectId, projectId))
            .limit(1);
          imageUrl = firstImage?.playbackUrl || firstImage?.originalUrl || undefined;
        }
      }

      designJson = createStarterDesign({
        type,
        ratio,
        headline,
        location,
        reporter,
        imageUrl,
        primaryColor: brand?.primaryColor,
        accentColor: brand?.accentColor,
      });
    }

    const [created] = await db
      .insert(designs)
      .values({
        projectId: projectId ?? null,
        newsId: newsId ?? null,
        type: designJson.type,
        ratio: designJson.ratio,
        templateId: templateId ?? null,
        engine: "konva",
        json: designJson as unknown as Record<string, unknown>,
        brandSnapshotId,
        status: "draft",
        createdBy: user.id,
      })
      .returning();

    await db.insert(designVersions).values({
      designId: created.id,
      version: 1,
      json: designJson as unknown as Record<string, unknown>,
      createdBy: user.id,
    });

    return NextResponse.json({ design: created }, { status: 201 });
  } catch (error) {
    return authErrorResponse(error);
  }
}

const bulkDeleteSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(100),
});

export async function DELETE(req: Request) {
  try {
    await requireApiUser("admin");
    const body = await req.json();
    const parsed = bulkDeleteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Provide at least one design id" },
        { status: 400 }
      );
    }
    const db = getDb();
    await db.delete(designs).where(inArray(designs.id, parsed.data.ids));
    return NextResponse.json({ deletedIds: parsed.data.ids });
  } catch (error) {
    return authErrorResponse(error);
  }
}

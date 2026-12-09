import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import { getDb, videoProjectVersions, videoProjects } from "@/db";
import { goonjVideoProjectSchema } from "@/lib/video-timeline/types";

const patchVideoProjectSchema = z.object({
  json: goonjVideoProjectSchema.optional(),
  status: z.enum(["draft", "published"]).optional(),
  createVersion: z.boolean().optional(),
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

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiUser("admin");
    const { id } = await params;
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

    const versions = await db
      .select()
      .from(videoProjectVersions)
      .where(eq(videoProjectVersions.videoProjectId, id))
      .orderBy(desc(videoProjectVersions.version))
      .limit(20);

    return NextResponse.json({ videoProject, versions });
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireApiUser("admin");
    const { id } = await params;
    const body = await req.json();
    const parsed = patchVideoProjectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid update payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const db = getDb();
    const [existing] = await db
      .select()
      .from(videoProjects)
      .where(eq(videoProjects.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: "Video project not found" },
        { status: 404 }
      );
    }

    const nextJson = parsed.data.json;
    const [updated] = await db
      .update(videoProjects)
      .set({
        ...(nextJson
          ? {
              json: nextJson as unknown as Record<string, unknown>,
              ratio: nextJson.meta.ratio,
              templateId: nextJson.meta.templateId,
            }
          : {}),
        ...(parsed.data.status ? { status: parsed.data.status } : {}),
        updatedAt: new Date(),
      })
      .where(eq(videoProjects.id, id))
      .returning();

    if (parsed.data.createVersion && nextJson) {
      const [latest] = await db
        .select({ version: videoProjectVersions.version })
        .from(videoProjectVersions)
        .where(eq(videoProjectVersions.videoProjectId, id))
        .orderBy(desc(videoProjectVersions.version))
        .limit(1);

      await db.insert(videoProjectVersions).values({
        videoProjectId: id,
        version: (latest?.version ?? 0) + 1,
        json: nextJson as unknown as Record<string, unknown>,
        createdBy: admin.id,
      });
    }

    return NextResponse.json({ videoProject: updated });
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiUser("admin");
    const { id } = await params;
    const db = getDb();
    await db.delete(videoProjects).where(eq(videoProjects.id, id));
    return NextResponse.json({ deletedId: id });
  } catch (error) {
    return authErrorResponse(error);
  }
}

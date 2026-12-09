import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import { designVersions, designs, getDb } from "@/db";
import { goonjDesignSchema } from "@/lib/design-engine/types";

const patchDesignSchema = z.object({
  json: goonjDesignSchema.optional(),
  status: z.enum(["draft", "published"]).optional(),
  templateId: z.string().max(64).nullable().optional(),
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
  { params }: { params: Promise<{ designId: string }> }
) {
  try {
    await requireApiUser("admin");
    const { designId } = await params;
    const db = getDb();

    const [design] = await db
      .select()
      .from(designs)
      .where(eq(designs.id, designId))
      .limit(1);

    if (!design) {
      return NextResponse.json({ error: "Design not found" }, { status: 404 });
    }

    const versions = await db
      .select()
      .from(designVersions)
      .where(eq(designVersions.designId, designId))
      .orderBy(desc(designVersions.version))
      .limit(20);

    return NextResponse.json({ design, versions });
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ designId: string }> }
) {
  try {
    const user = await requireApiUser("admin");
    const { designId } = await params;
    const body = await req.json();
    const parsed = patchDesignSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid design update", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const db = getDb();
    const [existing] = await db
      .select()
      .from(designs)
      .where(eq(designs.id, designId))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "Design not found" }, { status: 404 });
    }

    const nextJson = parsed.data.json;
    const [updated] = await db
      .update(designs)
      .set({
        ...(nextJson
          ? {
              json: nextJson as unknown as Record<string, unknown>,
              type: nextJson.type,
              ratio: nextJson.ratio,
            }
          : {}),
        ...(parsed.data.status ? { status: parsed.data.status } : {}),
        ...(parsed.data.templateId !== undefined
          ? { templateId: parsed.data.templateId }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(designs.id, designId))
      .returning();

    if (parsed.data.createVersion && nextJson) {
      const [latest] = await db
        .select({ version: designVersions.version })
        .from(designVersions)
        .where(eq(designVersions.designId, designId))
        .orderBy(desc(designVersions.version))
        .limit(1);

      await db.insert(designVersions).values({
        designId,
        version: (latest?.version ?? 0) + 1,
        json: nextJson as unknown as Record<string, unknown>,
        createdBy: user.id,
      });
    }

    return NextResponse.json({ design: updated });
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ designId: string }> }
) {
  try {
    await requireApiUser("admin");
    const { designId } = await params;
    const db = getDb();
    await db.delete(designs).where(eq(designs.id, designId));
    return NextResponse.json({ deletedId: designId });
  } catch (error) {
    return authErrorResponse(error);
  }
}

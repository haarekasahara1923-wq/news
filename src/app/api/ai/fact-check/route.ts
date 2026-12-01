import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import { factChecks, getDb } from "@/db";

const patchFactSchema = z.object({
  projectId: z.string().uuid(),
  action: z.enum(["edit", "verify"]),
  facts: z.record(z.string(), z.unknown()).optional(),
});

export async function GET(req: Request) {
  try {
    await requireApiUser("admin");
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");
    if (!projectId) {
      return NextResponse.json({ error: "projectId required" }, { status: 400 });
    }
    const db = getDb();
    const [row] = await db
      .select()
      .from(factChecks)
      .where(eq(factChecks.projectId, projectId))
      .limit(1);
    return NextResponse.json({ factCheck: row ?? null });
  } catch {
    return NextResponse.json({ error: "Failed to load fact check" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const admin = await requireApiUser("admin");
    const body = await req.json();
    const parsed = patchFactSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid fact check payload" }, { status: 400 });
    }

    const { projectId, action, facts } = parsed.data;
    const db = getDb();

    if (action === "edit") {
      // Editing facts automatically resets approval
      await db
        .insert(factChecks)
        .values({
          projectId,
          facts: facts ?? {},
          verifiedBy: null,
          verifiedAt: null,
          invalidatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: factChecks.projectId,
          set: {
            facts: facts ?? {},
            verifiedBy: null,
            verifiedAt: null,
            invalidatedAt: new Date(),
            updatedAt: new Date(),
          },
        });
    } else {
      await db
        .update(factChecks)
        .set({
          verifiedBy: admin.id,
          verifiedAt: new Date(),
          invalidatedAt: null,
          updatedAt: new Date(),
        })
        .where(eq(factChecks.projectId, projectId));
    }

    const [updated] = await db
      .select()
      .from(factChecks)
      .where(eq(factChecks.projectId, projectId))
      .limit(1);

    return NextResponse.json({ factCheck: updated ?? null });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "Failed to update fact check" }, { status: 500 });
  }
}

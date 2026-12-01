import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { requireApiUser } from "@/lib/auth-guard";
import { getDb, templates, templateVersions } from "@/db";
import { createTemplateSchema } from "@/lib/validation/template";

export async function GET() {
  try {
    await requireApiUser("admin");
    const db = getDb();
    const list = await db.select().from(templates).orderBy(desc(templates.updatedAt));
    const versions = await db
      .select()
      .from(templateVersions)
      .orderBy(desc(templateVersions.version));

    const latestByTpl = new Map<string, typeof versions[number]>();
    for (const v of versions) {
      if (!latestByTpl.has(v.templateId)) {
        latestByTpl.set(v.templateId, v);
      }
    }

    return NextResponse.json({
      templates: list.map((t) => ({
        ...t,
        latestVersion: latestByTpl.get(t.id) ?? null,
      })),
    });
  } catch {
    return NextResponse.json({ error: "Failed to load templates" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireApiUser("admin");
    const body = await req.json();
    const parsed = createTemplateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid template JSON" },
        { status: 400 }
      );
    }

    const { code, name, kind, status, config } = parsed.data;
    const db = getDb();

    const [existing] = await db
      .select()
      .from(templates)
      .where(eq(templates.code, code))
      .limit(1);

    let templateId: string;
    let nextVersion = 1;

    if (existing) {
      templateId = existing.id;
      const prevVersions = await db
        .select({ version: templateVersions.version })
        .from(templateVersions)
        .where(eq(templateVersions.templateId, existing.id))
        .orderBy(desc(templateVersions.version))
        .limit(1);
      nextVersion = (prevVersions[0]?.version ?? 0) + 1;

      await db
        .update(templates)
        .set({ name, status, updatedAt: new Date() })
        .where(eq(templates.id, existing.id));
    } else {
      const [created] = await db
        .insert(templates)
        .values({
          code,
          name,
          kind,
          isSystem: false,
          status,
        })
        .returning({ id: templates.id });
      templateId = created.id;
    }

    const [ver] = await db
      .insert(templateVersions)
      .values({
        templateId,
        version: nextVersion,
        configJson: config,
        createdBy: admin.id,
      })
      .returning();

    await db
      .update(templates)
      .set({ activeVersionId: ver.id, updatedAt: new Date() })
      .where(eq(templates.id, templateId));

    return NextResponse.json({ ok: true, templateId, version: ver }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "Failed to save template" }, { status: 500 });
  }
}

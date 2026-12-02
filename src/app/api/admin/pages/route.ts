import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import { auditLogs, getDb, sitePages } from "@/db";
import { getAllSitePages } from "@/lib/cms";

const updatePageSchema = z.object({
  slug: z.enum(["home", "about", "contact"]),
  title: z.string().trim().min(2).max(200),
  subtitle: z.string().max(1000).optional().default(""),
  heroImageUrl: z.string().max(1000).optional().default(""),
  body: z.string().max(8000).optional().default(""),
  extraJson: z.record(z.string(), z.unknown()).optional().default({}),
});

export async function GET() {
  try {
    await requireApiUser("admin");
    const pages = await getAllSitePages();
    return NextResponse.json({ pages });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "Failed to load site pages" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const admin = await requireApiUser("admin");
    const body = await req.json();
    const parsed = updatePageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid page content" },
        { status: 400 }
      );
    }

    const { slug, title, subtitle, heroImageUrl, body: bodyText, extraJson } =
      parsed.data;
    const db = getDb();

    const [existing] = await db
      .select({ id: sitePages.id })
      .from(sitePages)
      .where(eq(sitePages.slug, slug))
      .limit(1);

    if (existing) {
      await db
        .update(sitePages)
        .set({
          title,
          subtitle,
          heroImageUrl,
          body: bodyText,
          extraJson,
          updatedBy: admin.id,
          updatedAt: new Date(),
        })
        .where(eq(sitePages.id, existing.id));
    } else {
      await db.insert(sitePages).values({
        slug,
        title,
        subtitle,
        heroImageUrl,
        body: bodyText,
        extraJson,
        updatedBy: admin.id,
      });
    }

    await db.insert(auditLogs).values({
      actorId: admin.id,
      action: `cms.page.${slug}`,
      targetType: "site_page",
      targetId: slug,
    });

    revalidatePath("/");
    revalidatePath("/about");
    revalidatePath("/contact");

    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "Failed to save page" }, { status: 500 });
  }
}

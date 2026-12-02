import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import { getDb, brandSettings, auditLogs } from "@/db";

const brandingSchema = z.object({
  channelName: z.string().trim().min(1).max(100),
  tagline: z.string().trim().max(160).optional().default(""),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Invalid hex color"),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Invalid hex color"),
  fontFamily: z.string().trim().min(1).max(80),
  address: z.string().max(400).optional().default(""),
  phones: z.string().max(120).optional().default(""),
  email: z.string().max(160).optional().default(""),
  website: z.string().max(200).optional().default(""),
  tickerDefaults: z.string().max(400).optional().default(""),
  legalFooter: z.string().max(300).optional().default(""),
  socialHandles: z
    .object({
      youtube: z.string().max(120).optional(),
      instagram: z.string().max(120).optional(),
      facebook: z.string().max(120).optional(),
      x: z.string().max(120).optional(),
      whatsapp: z.string().max(120).optional(),
    })
    .optional()
    .default({}),
});

export async function GET() {
  try {
    await requireApiUser("admin");
    const db = getDb();
    const [existing] = await db.select().from(brandSettings).limit(1);
    return NextResponse.json({ branding: existing ?? null });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "Failed to load branding" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const admin = await requireApiUser("admin");
    const body = await req.json();
    const parsed = brandingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid branding settings" },
        { status: 400 }
      );
    }

    const db = getDb();
    const [existing] = await db.select({ id: brandSettings.id }).from(brandSettings).limit(1);

    let updated;
    if (existing) {
      [updated] = await db
        .update(brandSettings)
        .set({
          ...parsed.data,
          updatedBy: admin.id,
          updatedAt: new Date(),
        })
        .where(eq(brandSettings.id, existing.id))
        .returning();
    } else {
      [updated] = await db
        .insert(brandSettings)
        .values({
          ...parsed.data,
          updatedBy: admin.id,
        })
        .returning();
    }

    await db.insert(auditLogs).values({
      actorId: admin.id,
      action: "branding.updated",
      targetType: "brand_settings",
      targetId: updated.id,
    });

    revalidatePath("/");
    revalidatePath("/about");
    revalidatePath("/gallery");
    revalidatePath("/contact");

    return NextResponse.json({ branding: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "Failed to save branding" }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import { auditLogs, galleryItems, getDb } from "@/db";
import { deleteR2Object, extractR2KeyFromUrl } from "@/lib/r2";

const createGallerySchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().max(1000).optional().default(""),
  kind: z.enum(["image", "video", "pdf"]),
  mediaUrl: z.string().url(),
  thumbnailUrl: z.string().optional().default(""),
  cloudinaryPublicId: z.string().optional().default(""),
  r2Key: z.string().optional().default(""),
  category: z.string().trim().max(80).optional().default("General"),
  isPublished: z.boolean().optional().default(true),
  sortOrder: z.number().int().optional().default(0),
});

const updateGallerySchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().max(1000).optional(),
  category: z.string().trim().max(80).optional(),
  isPublished: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

export async function GET() {
  try {
    await requireApiUser("admin");
    const db = getDb();
    const items = await db
      .select()
      .from(galleryItems)
      .orderBy(asc(galleryItems.sortOrder), desc(galleryItems.createdAt));
    return NextResponse.json({ items });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "Failed to load gallery" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireApiUser("admin");
    const body = await req.json();
    const parsed = createGallerySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid gallery item" },
        { status: 400 }
      );
    }

    const db = getDb();
    const [created] = await db
      .insert(galleryItems)
      .values({
        ...parsed.data,
        createdBy: admin.id,
      })
      .returning();

    await db.insert(auditLogs).values({
      actorId: admin.id,
      action: "cms.gallery.create",
      targetType: "gallery_item",
      targetId: created.id,
    });

    revalidatePath("/");
    revalidatePath("/gallery");

    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "Failed to add gallery item" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const admin = await requireApiUser("admin");
    const body = await req.json();
    const parsed = updateGallerySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
    }

    const { id, ...fields } = parsed.data;
    const db = getDb();

    const [updated] = await db
      .update(galleryItems)
      .set({ ...fields, updatedAt: new Date() })
      .where(eq(galleryItems.id, id))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    await db.insert(auditLogs).values({
      actorId: admin.id,
      action: "cms.gallery.update",
      targetType: "gallery_item",
      targetId: id,
    });

    revalidatePath("/");
    revalidatePath("/gallery");

    return NextResponse.json({ item: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "Failed to update gallery item" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const admin = await requireApiUser("admin");
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }

    const db = getDb();
    const [existing] = await db
      .select({
        id: galleryItems.id,
        kind: galleryItems.kind,
        r2Key: galleryItems.r2Key,
        mediaUrl: galleryItems.mediaUrl,
      })
      .from(galleryItems)
      .where(eq(galleryItems.id, id))
      .limit(1);

    await db.delete(galleryItems).where(eq(galleryItems.id, id));

    if (existing && existing.kind === "video") {
      const keyToDelete =
        existing.r2Key || extractR2KeyFromUrl(existing.mediaUrl);
      if (keyToDelete) {
        try {
          await deleteR2Object(keyToDelete);
        } catch (delErr) {
          console.warn("Failed to delete R2 object for gallery item:", delErr);
        }
      }
    }

    await db.insert(auditLogs).values({
      actorId: admin.id,
      action: "cms.gallery.delete",
      targetType: "gallery_item",
      targetId: id,
    });

    revalidatePath("/");
    revalidatePath("/gallery");

    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "Failed to delete gallery item" }, { status: 500 });
  }
}

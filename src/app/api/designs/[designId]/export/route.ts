import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import {
  auditLogs,
  designExports,
  designs,
  getDb,
  projects,
  safetyReviews,
} from "@/db";
import { configureCloudinary } from "@/lib/cloudinary";
import { canExportDesignForSafety } from "@/lib/design-engine/safety";

const exportSchema = z.object({
  dataUrl: z
    .string()
    .regex(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/, "Invalid image data URL"),
  format: z.enum(["png", "jpg"]),
  width: z.number().int().min(100).max(5000),
  height: z.number().int().min(100).max(5000),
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
    const exportsList = await db
      .select()
      .from(designExports)
      .where(eq(designExports.designId, designId))
      .orderBy(desc(designExports.createdAt))
      .limit(20);

    return NextResponse.json({ exports: exportsList });
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ designId: string }> }
) {
  try {
    const admin = await requireApiUser("admin");
    const { designId } = await params;
    const body = await req.json();
    const parsed = exportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid export payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const db = getDb();
    const [design] = await db
      .select()
      .from(designs)
      .where(eq(designs.id, designId))
      .limit(1);

    if (!design) {
      return NextResponse.json({ error: "Design not found" }, { status: 404 });
    }

    if (design.projectId) {
      const [project] = await db
        .select({ safetyApproved: projects.safetyApproved })
        .from(projects)
        .where(eq(projects.id, design.projectId))
        .limit(1);

      const [review] = await db
        .select({
          hasHardBlock: safetyReviews.hasHardBlock,
          adminConsent: safetyReviews.adminConsent,
        })
        .from(safetyReviews)
        .where(eq(safetyReviews.projectId, design.projectId))
        .limit(1);

      const safetyGate = canExportDesignForSafety({
        hasHardBlock: review?.hasHardBlock,
        adminConsent: review?.adminConsent,
        safetyApproved: project?.safetyApproved,
      });

      if (!safetyGate.allowed) {
        return NextResponse.json(
          { error: safetyGate.reason, safetyBlocked: true },
          { status: 403 }
        );
      }
    }

    const { cloudinary, env } = configureCloudinary();
    const uploadResult = await cloudinary.uploader.upload(parsed.data.dataUrl, {
      folder: `${env.CLOUDINARY_FOLDER}/designs/${designId}`,
      resource_type: "image",
      format: parsed.data.format === "jpg" ? "jpg" : "png",
    });

    const [savedExport] = await db
      .insert(designExports)
      .values({
        designId,
        cloudinaryPublicId: uploadResult.public_id,
        cloudinaryUrl: uploadResult.secure_url,
        format: parsed.data.format,
        width: parsed.data.width,
        height: parsed.data.height,
        bytes: uploadResult.bytes ?? null,
      })
      .returning();

    await db.insert(auditLogs).values({
      actorId: admin.id,
      action: "design_exported",
      targetType: "design",
      targetId: designId,
      metadata: {
        exportId: savedExport.id,
        format: parsed.data.format,
        cloudinaryUrl: uploadResult.secure_url,
        projectId: design.projectId,
      },
    });

    return NextResponse.json({ export: savedExport }, { status: 201 });
  } catch (error) {
    return authErrorResponse(error);
  }
}

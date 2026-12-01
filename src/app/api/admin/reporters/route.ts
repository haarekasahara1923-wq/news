import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { and, count, desc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import {
  getDb,
  users,
  reporterProfiles,
  newsSubmissions,
  auditLogs,
} from "@/db";

const reporterActionSchema = z.object({
  userId: z.string().uuid(),
  action: z.enum([
    "approve",
    "reject",
    "block",
    "unblock",
    "reset_password",
    "update_notes",
    "save_doc",
  ]),
  assignedArea: z.string().max(120).optional(),
  internalNotes: z.string().max(1000).optional(),
  idDocPublicId: z.string().max(300).optional(),
  photoUrl: z.string().url().optional(),
});

export async function GET() {
  try {
    await requireApiUser("admin");
    const db = getDb();

    const rows = await db
      .select({
        id: users.id,
        name: users.name,
        mobile: users.mobile,
        email: users.email,
        status: users.status,
        mustChangePassword: users.mustChangePassword,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
        reporterCode: reporterProfiles.reporterCode,
        cityArea: reporterProfiles.cityArea,
        address: reporterProfiles.address,
        assignedArea: reporterProfiles.assignedArea,
        internalNotes: reporterProfiles.internalNotes,
        idDocPublicId: reporterProfiles.idDocPublicId,
        photoUrl: reporterProfiles.photoUrl,
        approvedAt: reporterProfiles.approvedAt,
      })
      .from(users)
      .leftJoin(reporterProfiles, eq(users.id, reporterProfiles.userId))
      .where(and(eq(users.role, "reporter"), isNull(users.deletedAt)))
      .orderBy(desc(users.createdAt));

    const subStats = await db
      .select({
        reporterId: newsSubmissions.reporterId,
        status: newsSubmissions.status,
        total: count(),
      })
      .from(newsSubmissions)
      .where(isNull(newsSubmissions.deletedAt))
      .groupBy(newsSubmissions.reporterId, newsSubmissions.status);

    const countsMap = new Map<
      string,
      { total: number; approved: number; rejected: number }
    >();
    for (const s of subStats) {
      const entry = countsMap.get(s.reporterId) ?? {
        total: 0,
        approved: 0,
        rejected: 0,
      };
      const n = Number(s.total);
      entry.total += n;
      if (s.status === "approved" || s.status === "published") {
        entry.approved += n;
      } else if (s.status === "rejected") {
        entry.rejected += n;
      }
      countsMap.set(s.reporterId, entry);
    }

    return NextResponse.json({
      reporters: rows.map((r) => ({
        ...r,
        hasIdDoc: Boolean(r.idDocPublicId),
        idDocPublicId: undefined,
        submissionCounts: countsMap.get(r.id) ?? {
          total: 0,
          approved: 0,
          rejected: 0,
        },
      })),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "Failed to load reporters" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const admin = await requireApiUser("admin");
    const body = await req.json();
    const parsed = reporterActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request" },
        { status: 400 }
      );
    }

    const { userId, action, assignedArea, internalNotes, idDocPublicId, photoUrl } =
      parsed.data;
    const db = getDb();

    const [target] = await db
      .select({ id: users.id, role: users.role })
      .from(users)
      .where(and(eq(users.id, userId), eq(users.role, "reporter"), isNull(users.deletedAt)))
      .limit(1);

    if (!target) {
      return NextResponse.json({ error: "Reporter not found" }, { status: 404 });
    }

    let tempPassword: string | undefined;

    if (action === "approve") {
      await db
        .update(users)
        .set({ status: "active", updatedAt: new Date() })
        .where(eq(users.id, userId));
      await db
        .update(reporterProfiles)
        .set({
          approvedBy: admin.id,
          approvedAt: new Date(),
          ...(assignedArea !== undefined ? { assignedArea } : {}),
          updatedAt: new Date(),
        })
        .where(eq(reporterProfiles.userId, userId));
    } else if (action === "reject") {
      await db
        .update(users)
        .set({
          status: "rejected",
          sessionVersion: sql`${users.sessionVersion} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(users.id, userId));
    } else if (action === "block") {
      await db
        .update(users)
        .set({
          status: "blocked",
          sessionVersion: sql`${users.sessionVersion} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(users.id, userId));
    } else if (action === "unblock") {
      await db
        .update(users)
        .set({ status: "active", updatedAt: new Date() })
        .where(eq(users.id, userId));
    } else if (action === "reset_password") {
      tempPassword = `Gnj@${crypto.randomBytes(3).toString("hex")}9`;
      const passwordHash = await bcrypt.hash(tempPassword, 12);
      await db
        .update(users)
        .set({
          passwordHash,
          mustChangePassword: true,
          sessionVersion: sql`${users.sessionVersion} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(users.id, userId));
    } else if (action === "update_notes") {
      await db
        .update(reporterProfiles)
        .set({
          ...(assignedArea !== undefined ? { assignedArea } : {}),
          ...(internalNotes !== undefined ? { internalNotes } : {}),
          updatedAt: new Date(),
        })
        .where(eq(reporterProfiles.userId, userId));
    } else if (action === "save_doc") {
      await db
        .update(reporterProfiles)
        .set({
          ...(idDocPublicId ? { idDocPublicId } : {}),
          ...(photoUrl ? { photoUrl } : {}),
          updatedAt: new Date(),
        })
        .where(eq(reporterProfiles.userId, userId));
    }

    await db.insert(auditLogs).values({
      actorId: admin.id,
      action: `reporter.${action}`,
      targetType: "user",
      targetId: userId,
    });

    return NextResponse.json({ ok: true, tempPassword });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "Failed to update reporter" }, { status: 500 });
  }
}

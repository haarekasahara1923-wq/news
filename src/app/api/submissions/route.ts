import { NextResponse } from "next/server";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { requireApiUser } from "@/lib/auth-guard";
import {
  getDb,
  newsSubmissions,
  mediaAssets,
  users,
  reporterProfiles,
  notifications,
  auditLogs,
} from "@/db";
import { createSubmissionSchema } from "@/lib/validation/submission";
import { isAllowedMediaUrl } from "@/lib/cloudinary";

export async function GET(req: Request) {
  try {
    const user = await requireApiUser();
    const db = getDb();
    const { searchParams } = new URL(req.url);
    const statusFilter = searchParams.get("status");

    const conditions = [isNull(newsSubmissions.deletedAt)];
    if (user.role === "reporter") {
      conditions.push(eq(newsSubmissions.reporterId, user.id));
    }
    if (statusFilter && statusFilter !== "all") {
      conditions.push(
        eq(
          newsSubmissions.status,
          statusFilter as (typeof newsSubmissions.status.enumValues)[number]
        )
      );
    }

    const rows = await db
      .select({
        id: newsSubmissions.id,
        reporterId: newsSubmissions.reporterId,
        intakeSource: newsSubmissions.intakeSource,
        headline: newsSubmissions.headline,
        whatFact: newsSubmissions.whatFact,
        whereFact: newsSubmissions.whereFact,
        whenFact: newsSubmissions.whenFact,
        whoFact: newsSubmissions.whoFact,
        details: newsSubmissions.details,
        sourceInfo: newsSubmissions.sourceInfo,
        category: newsSubmissions.category,
        location: newsSubmissions.location,
        consentGiven: newsSubmissions.consentGiven,
        status: newsSubmissions.status,
        adminNote: newsSubmissions.adminNote,
        publishedLinks: newsSubmissions.publishedLinks,
        submittedAt: newsSubmissions.submittedAt,
        createdAt: newsSubmissions.createdAt,
        updatedAt: newsSubmissions.updatedAt,
        reporterName: users.name,
        reporterMobile: users.mobile,
        reporterCode: reporterProfiles.reporterCode,
      })
      .from(newsSubmissions)
      .leftJoin(users, eq(newsSubmissions.reporterId, users.id))
      .leftJoin(reporterProfiles, eq(users.id, reporterProfiles.userId))
      .where(and(...conditions))
      .orderBy(desc(newsSubmissions.createdAt));

    const ids = rows.map((r) => r.id);
    const assets =
      ids.length > 0
        ? await db
            .select()
            .from(mediaAssets)
            .where(inArray(mediaAssets.submissionId, ids))
        : [];

    const assetsBySub = new Map<string, typeof assets>();
    for (const a of assets) {
      if (!a.submissionId) continue;
      const list = assetsBySub.get(a.submissionId) ?? [];
      list.push(a);
      assetsBySub.set(a.submissionId, list);
    }

    return NextResponse.json({
      submissions: rows.map((r) => ({
        ...r,
        media: assetsBySub.get(r.id) ?? [],
      })),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    return NextResponse.json({ error: "Failed to load submissions" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireApiUser();
    const body = await req.json();
    const parsed = createSubmissionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid submission data" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (data.action === "submit" && !data.consentGiven) {
      return NextResponse.json(
        { error: "Consent checkbox is required before submitting" },
        { status: 400 }
      );
    }

    for (const m of data.media) {
      if (!isAllowedMediaUrl(m.originalUrl)) {
        return NextResponse.json(
          { error: `Invalid media host for ${m.fileName}` },
          { status: 400 }
        );
      }
    }

    const db = getDb();
    const targetReporterId =
      user.role === "admin" && data.reporterId ? data.reporterId : user.id;

    const status = data.action === "submit" ? "submitted" : "draft";
    const intakeSource =
      user.role === "admin" ? data.intakeSource ?? "quick_add" : "portal";

    let submissionId = data.id;

    if (submissionId) {
      const [existing] = await db
        .select({ id: newsSubmissions.id, reporterId: newsSubmissions.reporterId })
        .from(newsSubmissions)
        .where(eq(newsSubmissions.id, submissionId))
        .limit(1);

      if (!existing) {
        return NextResponse.json({ error: "Submission not found" }, { status: 404 });
      }
      if (user.role === "reporter" && existing.reporterId !== user.id) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      await db
        .update(newsSubmissions)
        .set({
          headline: data.headline,
          whatFact: data.whatFact,
          whereFact: data.whereFact,
          whenFact: data.whenFact,
          whoFact: data.whoFact,
          details: data.details,
          sourceInfo: data.sourceInfo,
          category: data.category,
          location: data.location,
          consentGiven: data.consentGiven,
          status,
          submittedAt: status === "submitted" ? new Date() : undefined,
          updatedAt: new Date(),
        })
        .where(eq(newsSubmissions.id, submissionId));

      await db
        .delete(mediaAssets)
        .where(eq(mediaAssets.submissionId, submissionId));
    } else {
      const [created] = await db
        .insert(newsSubmissions)
        .values({
          reporterId: targetReporterId,
          createdBy: user.id,
          intakeSource,
          headline: data.headline,
          whatFact: data.whatFact,
          whereFact: data.whereFact,
          whenFact: data.whenFact,
          whoFact: data.whoFact,
          details: data.details,
          sourceInfo: data.sourceInfo,
          category: data.category,
          location: data.location,
          consentGiven: data.consentGiven,
          status,
          submittedAt: status === "submitted" ? new Date() : null,
        })
        .returning({ id: newsSubmissions.id });
      submissionId = created.id;
    }

    if (data.media.length > 0) {
      await db.insert(mediaAssets).values(
        data.media.map((m) => ({
          submissionId,
          uploadedBy: user.id,
          kind: m.kind,
          fileName: m.fileName,
          cloudinaryPublicId: m.cloudinaryPublicId || "",
          r2Key: m.r2Key ?? null,
          mimeType: m.mimeType ?? null,
          originalUrl: m.originalUrl,
          playbackUrl: m.playbackUrl ?? null,
          width: m.width ?? null,
          height: m.height ?? null,
          durationSec: m.durationSec ? String(m.durationSec) : null,
          bytes: m.bytes ?? null,
        }))
      );
    }

    if (status === "submitted" && user.role === "reporter") {
      const admins = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.role, "admin"), eq(users.status, "active")));

      if (admins.length > 0) {
        await db.insert(notifications).values(
          admins.map((a) => ({
            userId: a.id,
            type: "new_submission",
            title: "New News Submission",
            body: `${user.name}: ${data.headline}`,
            linkUrl: "/admin/news-desk",
          }))
        );
      }
    }

    await db.insert(auditLogs).values({
      actorId: user.id,
      action: `submission.${status}`,
      targetType: "news_submission",
      targetId: submissionId,
    });

    return NextResponse.json({ ok: true, id: submissionId, status }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    console.error("Create submission error:", err);
    return NextResponse.json({ error: "Failed to save submission" }, { status: 500 });
  }
}

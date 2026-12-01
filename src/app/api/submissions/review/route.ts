import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { requireApiUser } from "@/lib/auth-guard";
import { getDb, newsSubmissions, notifications, auditLogs } from "@/db";
import { reviewSubmissionSchema } from "@/lib/validation/submission";

export async function PATCH(req: Request) {
  try {
    const admin = await requireApiUser("admin");
    const body = await req.json();
    const parsed = reviewSubmissionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid review payload" },
        { status: 400 }
      );
    }

    const { submissionId, status, adminNote, publishedLinks } = parsed.data;
    const db = getDb();

    const [sub] = await db
      .select({
        id: newsSubmissions.id,
        reporterId: newsSubmissions.reporterId,
        headline: newsSubmissions.headline,
      })
      .from(newsSubmissions)
      .where(eq(newsSubmissions.id, submissionId))
      .limit(1);

    if (!sub) {
      return NextResponse.json({ error: "Submission not found" }, { status: 404 });
    }

    await db
      .update(newsSubmissions)
      .set({
        status,
        adminNote: adminNote ?? null,
        publishedLinks: publishedLinks ?? undefined,
        reviewedBy: admin.id,
        reviewedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(newsSubmissions.id, submissionId));

    await db.insert(notifications).values({
      userId: sub.reporterId,
      type: "submission_review",
      title: `Submission ${status.replace("_", " ")}`,
      body: adminNote ? `${sub.headline} — Note: ${adminNote}` : sub.headline,
      linkUrl: "/reporter",
    });

    await db.insert(auditLogs).values({
      actorId: admin.id,
      action: `submission.review.${status}`,
      targetType: "news_submission",
      targetId: submissionId,
      metadata: { adminNote },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "Failed to review submission" }, { status: 500 });
  }
}

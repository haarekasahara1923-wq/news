import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { requireApiUser } from "@/lib/auth-guard";
import { getDb, reporterProfiles } from "@/db";
import { getPrivateDocSignedUrl } from "@/lib/cloudinary";

export async function GET(req: Request) {
  try {
    await requireApiUser("admin");
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId");
    if (!userId) {
      return NextResponse.json({ error: "userId is required" }, { status: 400 });
    }

    const db = getDb();
    const [profile] = await db
      .select({ idDocPublicId: reporterProfiles.idDocPublicId })
      .from(reporterProfiles)
      .where(eq(reporterProfiles.userId, userId))
      .limit(1);

    if (!profile?.idDocPublicId) {
      return NextResponse.json({ error: "No ID document uploaded" }, { status: 404 });
    }

    const signedUrl = getPrivateDocSignedUrl(profile.idDocPublicId);
    return NextResponse.json({ signedUrl });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ error: "Failed to sign document URL" }, { status: 500 });
  }
}

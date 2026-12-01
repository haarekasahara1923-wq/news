import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { requireApiUser } from "@/lib/auth-guard";
import { getDb, users, auditLogs } from "@/db";
import { changePasswordSchema } from "@/lib/validation/auth";

export async function POST(req: Request) {
  try {
    const authUser = await requireApiUser();
    const body = await req.json();
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const db = getDb();
    const [dbUser] = await db
      .select({ id: users.id, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, authUser.id))
      .limit(1);

    if (!dbUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const matches = await bcrypt.compare(
      parsed.data.currentPassword,
      dbUser.passwordHash
    );
    if (!matches) {
      return NextResponse.json(
        { error: "Current password is incorrect" },
        { status: 400 }
      );
    }

    const newHash = await bcrypt.hash(parsed.data.newPassword, 12);
    const [updated] = await db
      .update(users)
      .set({
        passwordHash: newHash,
        mustChangePassword: false,
        sessionVersion: sql`${users.sessionVersion} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(users.id, authUser.id))
      .returning({ sessionVersion: users.sessionVersion });

    await db.insert(auditLogs).values({
      actorId: authUser.id,
      action: "user.password_changed",
      targetType: "user",
      targetId: authUser.id,
    });

    return NextResponse.json({
      ok: true,
      sessionVersion: updated.sessionVersion,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: "Failed to change password" },
      { status: 500 }
    );
  }
}

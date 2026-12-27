import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth-guard";
import { auditLogs, getDb, oneTimeAccessCodes } from "@/db";
import {
  generateOneTimePasscode,
  hashOneTimePasscode,
} from "@/lib/one-time-passcode";
import { SESSION_MAX_AGE_MS } from "@/auth.config";

export async function POST() {
  try {
    const admin = await requireApiUser("admin");
    const db = getDb();

    const code = generateOneTimePasscode();
    const codeHash = hashOneTimePasscode(code);
    const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_MS);

    await db.insert(oneTimeAccessCodes).values({
      userId: admin.id,
      codeHash,
      expiresAt,
    });

    await db.insert(auditLogs).values({
      actorId: admin.id,
      action: "admin_one_time_code_generated",
      targetType: "user",
      targetId: admin.id,
      metadata: { expiresAt: expiresAt.toISOString() },
    });

    return NextResponse.json(
      { code, expiresAt: expiresAt.toISOString() },
      { status: 201 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed";
    if (message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (message === "FORBIDDEN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

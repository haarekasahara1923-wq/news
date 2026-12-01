import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import crypto from "crypto";
import { getDb, users, reporterProfiles, auditLogs } from "@/db";
import { reporterSignupSchema } from "@/lib/validation/auth";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = reporterSignupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const { name, mobile, password, cityArea, address, email } = parsed.data;
    const db = getDb();

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.mobile, mobile))
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json(
        { error: "This mobile number is already registered" },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const reporterCode = `GNJ-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    const [createdUser] = await db
      .insert(users)
      .values({
        name,
        mobile,
        email: email || null,
        passwordHash,
        role: "reporter", // Strictly hardcoded; nobody can sign up as admin
        status: "pending",
        sessionVersion: 1,
        mustChangePassword: false,
      })
      .returning({ id: users.id });

    await db.insert(reporterProfiles).values({
      userId: createdUser.id,
      reporterCode,
      cityArea,
      address,
    });

    await db.insert(auditLogs).values({
      actorId: createdUser.id,
      action: "reporter.signup",
      targetType: "user",
      targetId: createdUser.id,
      metadata: { mobile, cityArea },
    });

    return NextResponse.json(
      { ok: true, status: "pending", reporterCode },
      { status: 201 }
    );
  } catch (err) {
    console.error("Signup error:", err);
    return NextResponse.json(
      { error: "Unable to create account right now" },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import {
  auditLogs,
  getDb,
  guidelines,
  projects,
  safetyReviews,
  usageLogs,
} from "@/db";
import { getServerEnv } from "@/lib/env";
import { DEFAULT_GUIDELINES } from "@/app/api/guidelines/route";
import { safetyFlagSchema, safetyResponseSchema } from "@/lib/validation/safety";

const runCheckSchema = z.object({
  projectId: z.string().uuid(),
  contentText: z.string().trim().min(3).max(12000),
});

const approveSafetySchema = z.object({
  projectId: z.string().uuid(),
  adminOverrideReason: z.string().trim().max(1000).optional().default(""),
  adminConsent: z.boolean(),
  hardBlockResolved: z.boolean().default(false),
});

export async function GET(req: Request) {
  try {
    await requireApiUser("admin");
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");
    if (!projectId) {
      return NextResponse.json({ error: "projectId required" }, { status: 400 });
    }
    const db = getDb();
    const [review] = await db
      .select()
      .from(safetyReviews)
      .where(eq(safetyReviews.projectId, projectId))
      .limit(1);
    return NextResponse.json({ review: review ?? null });
  } catch {
    return NextResponse.json({ error: "Failed to load safety review" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireApiUser("admin");
    const body = await req.json();
    const parsed = runCheckSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid safety check input" }, { status: 400 });
    }

    const db = getDb();
    const env = getServerEnv();
    let dbGuidelines = await db.select().from(guidelines);
    if (dbGuidelines.length === 0) {
      for (const g of DEFAULT_GUIDELINES) {
        await db.insert(guidelines).values(g).onConflictDoNothing({ target: guidelines.slug });
      }
      dbGuidelines = await db.select().from(guidelines);
    }

    const validSlugs = new Set(dbGuidelines.map((g) => g.slug));
    const slugList = Array.from(validSlugs).join(", ");

    const systemPrompt = `You are a broadcast compliance & safety reviewer for Goonj News Studio.
Analyze the news text ONLY against these allowed guideline slugs: ${slugList}.
NEVER invent a rule that does not map to one of the allowed guideline slugs.
Use severity "hard_block" ONLY for:
- "sexual-offence-victim" (identifying a sexual offence victim)
- "minor-identity" (identifying a child victim or accused)
Use severity "advisory" for graphic violence, defamation/unverified allegations, communal content, privacy/PII, election MCC, copyright.
Explain each flag clearly in Hindi (Devanagari).
Return ONLY valid JSON: { "flags": [{ "category": "...", "severity": "hard_block"|"advisory", "explanationHi": "...", "guidelineSlug": "..." }] }`;

    let flags: Array<z.infer<typeof safetyFlagSchema>> = [];

    if (env.GEMINI_API_KEY || env.GROQ_API_KEY) {
      try {
        let rawJsonText = '{"flags":[]}';
        if (env.GEMINI_API_KEY) {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent?key=${env.GEMINI_API_KEY}`;
          const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents: [{ role: "user", parts: [{ text: parsed.data.contentText }] }],
              generationConfig: { temperature: 0.1, responseMimeType: "application/json" },
            }),
          });
          if (res.ok) {
            const j = await res.json();
            rawJsonText = j?.candidates?.[0]?.content?.parts?.[0]?.text ?? '{"flags":[]}';
          }
        } else if (env.GROQ_API_KEY) {
          const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${env.GROQ_API_KEY}`,
            },
            body: JSON.stringify({
              model: env.GROQ_TEXT_MODEL,
              temperature: 0.1,
              response_format: { type: "json_object" },
              messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: parsed.data.contentText },
              ],
            }),
          });
          if (res.ok) {
            const j = await res.json();
            rawJsonText = j?.choices?.[0]?.message?.content ?? '{"flags":[]}';
          }
        }

        const validated = safetyResponseSchema.parse(JSON.parse(rawJsonText));
        // Enforce that every flag links to a valid guideline slug
        flags = validated.flags.filter((f) => validSlugs.has(f.guidelineSlug));
      } catch (err) {
        console.warn("AI safety check fallback:", err);
      }
    }

    const hasHardBlock = flags.some((f) => f.severity === "hard_block");

    const [saved] = await db
      .insert(safetyReviews)
      .values({
        projectId: parsed.data.projectId,
        aiFlags: flags,
        hasHardBlock,
        hardBlockResolved: !hasHardBlock,
        adminConsent: false,
      })
      .onConflictDoUpdate({
        target: safetyReviews.projectId,
        set: {
          aiFlags: flags,
          hasHardBlock,
          hardBlockResolved: !hasHardBlock,
          adminConsent: false,
          reviewedAt: null,
          updatedAt: new Date(),
        },
      })
      .returning();

    await db.insert(usageLogs).values({
      userId: admin.id,
      service: "safety_ai",
      modelOrAction: "safety_check",
      units: 1,
      estimatedUsd: "0.001000",
    });

    return NextResponse.json({ review: saved });
  } catch {
    return NextResponse.json({ error: "Safety check failed" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const admin = await requireApiUser("admin");
    const body = await req.json();
    const parsed = approveSafetySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid approval payload" }, { status: 400 });
    }

    const { projectId, adminOverrideReason, adminConsent, hardBlockResolved } =
      parsed.data;
    const db = getDb();

    const [existing] = await db
      .select()
      .from(safetyReviews)
      .where(eq(safetyReviews.projectId, projectId))
      .limit(1);

    if (existing?.hasHardBlock && !hardBlockResolved) {
      return NextResponse.json(
        {
          error:
            "Hard block active: identifying content of minor or sexual offence victim must be removed/blurred first.",
        },
        { status: 400 }
      );
    }

    if (!adminConsent) {
      return NextResponse.json(
        { error: "Admin consent checkbox is required" },
        { status: 400 }
      );
    }

    await db
      .insert(safetyReviews)
      .values({
        projectId,
        hasHardBlock: existing?.hasHardBlock ?? false,
        hardBlockResolved: true,
        adminOverrideReason,
        adminConsent: true,
        reviewedBy: admin.id,
        reviewedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: safetyReviews.projectId,
        set: {
          hardBlockResolved: true,
          adminOverrideReason,
          adminConsent: true,
          reviewedBy: admin.id,
          reviewedAt: new Date(),
          updatedAt: new Date(),
        },
      });

    await db
      .update(projects)
      .set({ safetyApproved: true, updatedAt: new Date() })
      .where(eq(projects.id, projectId));

    await db.insert(auditLogs).values({
      actorId: admin.id,
      action: "safety.approved",
      targetType: "project",
      targetId: projectId,
      metadata: {
        reason: adminOverrideReason,
        warningsCount: existing?.aiFlags?.length ?? 0,
      },
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to approve safety review" }, { status: 500 });
  }
}

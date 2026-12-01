import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import {
  aiGenerations,
  factChecks,
  getDb,
  projects,
  usageLogs,
} from "@/db";
import {
  generateNewsPackageWithFallback,
  getMonthlySpendStatus,
} from "@/lib/ai/text-engine";

const generateReqSchema = z.object({
  projectId: z.string().uuid(),
  factsText: z.string().trim().min(5).max(12000),
  language: z.enum(["hi", "hinglish", "en"]).default("hi"),
  tone: z.enum(["serious", "neutral", "energetic"]).default("serious"),
  lengthMode: z.enum(["shorter", "normal", "longer"]).default("normal"),
  lockedFields: z.array(z.string()).default([]),
  currentValues: z.record(z.string(), z.unknown()).default({}),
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
    const history = await db
      .select()
      .from(aiGenerations)
      .where(eq(aiGenerations.projectId, projectId))
      .orderBy(desc(aiGenerations.version))
      .limit(10);
    return NextResponse.json({ history });
  } catch {
    return NextResponse.json({ error: "Failed to load history" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireApiUser("admin");
    const body = await req.json();
    const parsed = generateReqSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid AI request" },
        { status: 400 }
      );
    }

    const spend = await getMonthlySpendStatus();
    if (spend.hardStop) {
      return NextResponse.json(
        {
          error: `Monthly AI budget cap ($${spend.budgetUsd}) reached ($${spend.spentUsd.toFixed(2)}). Increase cap in Settings to continue.`,
        },
        { status: 402 }
      );
    }

    const {
      projectId,
      factsText,
      language,
      tone,
      lengthMode,
      lockedFields,
      currentValues,
    } = parsed.data;

    const result = await generateNewsPackageWithFallback({
      factsText,
      language,
      tone,
      lengthMode,
    });

    // Respect locked fields: keep currentValues for any locked key
    const merged: Record<string, unknown> = { ...result.data };
    for (const key of lockedFields) {
      if (key in currentValues) {
        merged[key] = currentValues[key];
      }
    }

    const db = getDb();
    const prev = await db
      .select({ version: aiGenerations.version })
      .from(aiGenerations)
      .where(eq(aiGenerations.projectId, projectId))
      .orderBy(desc(aiGenerations.version))
      .limit(1);
    const nextVersion = (prev[0]?.version ?? 0) + 1;

    await db.insert(aiGenerations).values({
      projectId,
      provider: result.provider,
      model: result.model,
      taskType: "news_package",
      outputTokens: result.tokens,
      lockedFields,
      outputJson: merged,
      version: nextVersion,
    });

    await db
      .insert(factChecks)
      .values({
        projectId,
        facts: result.data.factChecklist,
      })
      .onConflictDoUpdate({
        target: factChecks.projectId,
        set: {
          facts: result.data.factChecklist,
          verifiedBy: null,
          verifiedAt: null,
          invalidatedAt: new Date(),
          updatedAt: new Date(),
        },
      });

    await db
      .update(projects)
      .set({ language, tone, updatedAt: new Date() })
      .where(eq(projects.id, projectId));

    await db.insert(usageLogs).values({
      userId: admin.id,
      service: result.provider,
      modelOrAction: `${result.model}:generate`,
      units: result.tokens,
      estimatedUsd: String((result.tokens * 0.0000005).toFixed(6)),
    });

    return NextResponse.json({
      generated: merged,
      version: nextVersion,
      spendWarning: spend.warning,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (msg === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    console.error("AI Generate error:", err);
    return NextResponse.json({ error: msg || "AI generation failed" }, { status: 500 });
  }
}

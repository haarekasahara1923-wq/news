import { describe, expect, it } from "vitest";
import {
  aiNewsPackageSchema,
  buildFactSafePrompt,
} from "@/lib/ai/text-engine";

describe("AI Text Engine & Fact Safety", () => {
  it("validates structured AI news package JSON", () => {
    const parsed = aiNewsPackageSchema.safeParse({
      headlines: ["जयपुर में बारिश", "सड़कों पर जलभराव", "प्रशासन अलर्ट"],
      subheadline: "निचले इलाकों में राहत कार्य जारी",
      script30s: "जयपुर में भारी बारिश हुई है।",
      missingFacts: ["कुल बारिश मिलीमीटर में"],
      factChecklist: {
        names: [],
        numbers: [],
        dates: [],
        places: ["जयपुर"],
        quotes: [],
      },
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects malformed AI JSON without headlines", () => {
    const parsed = aiNewsPackageSchema.safeParse({ headlines: [] });
    expect(parsed.success).toBe(false);
  });

  it("includes strict fact-safety and untrusted-data rules in prompt", () => {
    const prompt = buildFactSafePrompt({
      language: "hi",
      tone: "serious",
      lengthMode: "normal",
    });
    expect(prompt).toContain("NEVER invent");
    expect(prompt).toContain("UNTRUSTED DATA");
    expect(prompt).toContain("missingFacts");
  });
});

import { describe, expect, it } from "vitest";
import { safetyResponseSchema } from "@/lib/validation/safety";
import { templateConfigSchema } from "@/lib/validation/template";

describe("Safety Check & Hard Block validation", () => {
  it("validates safety flags with required guideline slugs", () => {
    const parsed = safetyResponseSchema.safeParse({
      flags: [
        {
          category: "minor-identity",
          severity: "hard_block",
          explanationHi: "नाबालिग की पहचान उजागर हो रही है।",
          guidelineSlug: "minor-identity",
        },
      ],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.flags[0].severity).toBe("hard_block");
    }
  });
});

describe("Template Studio JSON validation", () => {
  it("validates safe JSON template config without executable code", () => {
    const parsed = templateConfigSchema.safeParse({
      baseCode: "V1",
      primaryColor: "#1D4ED8",
      accentColor: "#F97316",
      animationPreset: "zoom",
      showTicker: true,
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects invalid hex colors", () => {
    const parsed = templateConfigSchema.safeParse({
      baseCode: "V1",
      primaryColor: "red",
    });
    expect(parsed.success).toBe(false);
  });
});

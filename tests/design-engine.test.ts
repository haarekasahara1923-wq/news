import { describe, expect, it, afterEach } from "vitest";
import {
  bindDesignPlaceholders,
  createStarterDesign,
  getDesignDimensions,
  goonjDesignSchema,
} from "../src/lib/design-engine/types";
import {
  ALL_DESIGN_PRESETS,
  FLYER_PRESETS,
  YOUTUBE_PRESETS,
  buildDesignFromPreset,
  resizeDesignToRatio,
} from "../src/lib/design-engine/presets";
import { canExportDesignForSafety } from "../src/lib/design-engine/safety";
import {
  goonjDesignToPolotnoJson,
  isPolotnoTrialEnabled,
  polotnoJsonToGoonjDesign,
} from "../src/lib/design-engine/polotno/converter";

describe("design-engine schema, presets, safety & polotno adapter", () => {
  const origEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...origEnv };
  });

  it("returns exact dimensions for all supported aspect ratios", () => {
    expect(getDesignDimensions("1:1")).toEqual({ width: 1080, height: 1080 });
    expect(getDesignDimensions("4:5")).toEqual({ width: 1080, height: 1350 });
    expect(getDesignDimensions("9:16")).toEqual({ width: 1080, height: 1920 });
    expect(getDesignDimensions("16:9")).toEqual({ width: 1280, height: 720 });
  });

  it("creates a valid starter design with Devanagari matras", () => {
    const hindiText = "क्षेत्रीय प्रशासन और ज्ञान-विज्ञान ऑडिट त्रुटि रहित";
    const design = createStarterDesign({
      type: "thumbnail",
      ratio: "16:9",
      headline: hindiText,
      location: "जयपुर",
      reporter: "रमेश शर्मा",
      imageUrl: "https://res.cloudinary.com/demo/image/upload/sample.jpg",
    });

    const parsed = goonjDesignSchema.safeParse(design);
    expect(parsed.success).toBe(true);
    expect(design.width).toBe(1280);
    expect(design.height).toBe(720);
    const headlineLayer = design.layers.find((l) => l.id === "headline-1");
    expect(headlineLayer?.type === "text" && headlineLayer.text).toBe(hindiText);
  });

  it("rejects invalid design payloads", () => {
    const invalid = goonjDesignSchema.safeParse({
      version: 1,
      type: "flyer",
      ratio: "1:1",
      width: 100,
      height: 100,
      background: { type: "solid", color: "#000000" },
      layers: [{ id: "bad", type: "unknown", x: 0, y: 0, width: 50, height: 50 }],
    });
    expect(invalid.success).toBe(false);
  });

  it("binds placeholder tokens in text, badge, and image layers", () => {
    const base = createStarterDesign({
      headline: "{{headline}}",
      location: "{{location}}",
      reporter: "{{reporter}}",
      imageUrl: "{{heroImage}}",
    });

    const bound = bindDesignPlaceholders(base, {
      headline: "नई शिक्षा नीति अपडेट",
      location: "उदयपुर",
      reporter: "अनीता वर्मा",
      heroImage: "https://res.cloudinary.com/demo/image/upload/v1/news.jpg",
    });

    const headlineLayer = bound.layers.find((l) => l.id === "headline-1");
    const metaLayer = bound.layers.find((l) => l.id === "meta-1");
    const heroLayer = bound.layers.find((l) => l.type === "image");

    expect(headlineLayer?.type === "text" && headlineLayer.text).toBe(
      "नई शिक्षा नीति अपडेट"
    );
    expect(metaLayer?.type === "text" && metaLayer.text).toContain("उदयपुर");
    expect(metaLayer?.type === "text" && metaLayer.text).toContain("अनीता वर्मा");
    expect(heroLayer?.type === "image" && heroLayer.src).toBe(
      "https://res.cloudinary.com/demo/image/upload/v1/news.jpg"
    );
  });

  it("builds valid GoonjDesign JSON for all 12 flyer presets and 4 YouTube presets", () => {
    expect(FLYER_PRESETS).toHaveLength(12);
    expect(YOUTUBE_PRESETS).toHaveLength(4);
    for (const preset of ALL_DESIGN_PRESETS) {
      for (const ratio of preset.supportedRatios) {
        const built = buildDesignFromPreset(preset.id, ratio);
        const parsed = goonjDesignSchema.safeParse(built);
        expect(parsed.success).toBe(true);
      }
    }
  });

  it("resizes designs across ratios proportionally", () => {
    const square = buildDesignFromPreset("F1", "1:1");
    const story = resizeDesignToRatio(square, "9:16");
    expect(story.ratio).toBe("9:16");
    expect(story.width).toBe(1080);
    expect(story.height).toBe(1920);
    expect(goonjDesignSchema.safeParse(story).success).toBe(true);
  });

  it("refuses export when safety check has a hard block", () => {
    const blocked = canExportDesignForSafety({ hasHardBlock: true });
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toContain("Safety Check");

    const ok = canExportDesignForSafety({ hasHardBlock: false });
    expect(ok.allowed).toBe(true);
  });

  it("converts GoonjDesign <-> Polotno JSON and blocks Polotno trial in production", () => {
    process.env.NEXT_PUBLIC_ENABLE_POLOTNO_TRIAL = "true";
    process.env.NEXT_PUBLIC_POLOTNO_KEY = "test-key";
    process.env.VERCEL_ENV = "production";
    expect(isPolotnoTrialEnabled()).toBe(false);

    process.env.VERCEL_ENV = "preview";
    expect(isPolotnoTrialEnabled()).toBe(true);

    const design = createStarterDesign({
      headline: "ब्रेकिंग न्यूज़ टेस्ट",
      imageUrl: "https://res.cloudinary.com/demo/image/upload/sample.jpg",
    });
    const { polotno } = goonjDesignToPolotnoJson(design);
    const roundTrip = polotnoJsonToGoonjDesign(polotno);
    expect(roundTrip.design.width).toBe(design.width);
    expect(roundTrip.design.height).toBe(design.height);
    expect(goonjDesignSchema.safeParse(roundTrip.design).success).toBe(true);
  });
});

import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { buildExportFileName } from "@/lib/render/render-service";
import { FLYER_CATALOG, getDimensions } from "@/remotion/types";

describe("Remotion dimensions & flyer catalog", () => {
  it("provides exact dimensions for all supported aspect ratios", () => {
    expect(getDimensions("9:16")).toEqual({ width: 1080, height: 1920 });
    expect(getDimensions("16:9")).toEqual({ width: 1920, height: 1080 });
    expect(getDimensions("1:1")).toEqual({ width: 1080, height: 1080 });
    expect(getDimensions("4:5")).toEqual({ width: 1080, height: 1350 });
  });

  it("includes all 12 flyer templates F1-F12", () => {
    expect(FLYER_CATALOG).toHaveLength(12);
    expect(FLYER_CATALOG[0].code).toBe("F1");
    expect(FLYER_CATALOG[11].code).toBe("F12");
  });

  it("formats export filenames as goonj_date_slug_ratio", () => {
    const name = buildExportFileName("Jaipur Rain Alert!", "9:16", "mp4");
    expect(name).toMatch(/^goonj_\d{8}_jaipur-rain-alert_9x16\.mp4$/);
  });
});

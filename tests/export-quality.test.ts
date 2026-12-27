import { describe, expect, it } from "vitest";
import {
  EXPORT_QUALITY_LIST,
  getExportDimensions,
  resolveExportQuality,
} from "@/lib/render/quality";

describe("Export quality presets", () => {
  it("exposes 360p, 540p, 720p, and 1080p options", () => {
    expect(EXPORT_QUALITY_LIST.map((p) => p.id)).toEqual([
      "360p",
      "540p",
      "720p",
      "1080p",
    ]);
  });

  it("resolves valid qualities and falls back safely to 1080p", () => {
    expect(resolveExportQuality("360p").scale).toBeCloseTo(1 / 3);
    expect(resolveExportQuality("720p").scale).toBeCloseTo(2 / 3);
    expect(resolveExportQuality("unknown").id).toBe("1080p");
  });

  it("computes exact even dimensions for 9:16, 16:9, and 1:1", () => {
    expect(getExportDimensions("9:16", "360p")).toEqual({ width: 360, height: 640 });
    expect(getExportDimensions("9:16", "720p")).toEqual({ width: 720, height: 1280 });
    expect(getExportDimensions("16:9", "360p")).toEqual({ width: 640, height: 360 });
    expect(getExportDimensions("16:9", "720p")).toEqual({ width: 1280, height: 720 });
    expect(getExportDimensions("1:1", "540p")).toEqual({ width: 540, height: 540 });
    expect(getExportDimensions("9:16", "1080p")).toEqual({ width: 1080, height: 1920 });
  });
});

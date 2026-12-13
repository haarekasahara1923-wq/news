import fs from "node:fs";
import path from "node:path";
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

  it("preserves Vercel Sandbox + Remotion pre-bundle regression guards", () => {
    const root = process.cwd();
    const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
    expect(pkg.scripts.postinstall).toContain("patch-remotion-vercel.mjs");
    expect(pkg.scripts.build).toContain("bundle-remotion.mjs");

    const bundleScript = fs.readFileSync(
      path.join(root, "scripts", "bundle-remotion.mjs"),
      "utf8"
    );
    expect(bundleScript).toContain("devtool: false");

    const patchScript = fs.readFileSync(
      path.join(root, "scripts", "patch-remotion-vercel.mjs"),
      "utf8"
    );
    expect(patchScript).toContain("apt-get");
    expect(patchScript).toContain('"progress.json"');
    expect(patchScript).toContain("${sandbox.cwd}");

    const nextConfig = fs.readFileSync(path.join(root, "next.config.ts"), "utf8");
    expect(nextConfig).toContain(".remotion-bundle/**/*");
    expect(nextConfig).not.toContain('"@remotion/vercel"');
    expect(nextConfig).not.toContain('"@vercel/sandbox"');
  });
});

import { describe, expect, it } from "vitest";
import {
  getVideoDimensions,
  goonjVideoProjectSchema,
} from "../src/lib/video-timeline/types";
import {
  buildCloudinaryProxyUrl,
  deleteClip,
  duplicateClip,
  snapTime,
  splitClipAtTime,
  trimClip,
} from "../src/lib/video-timeline/ops";
import {
  VIDEO_TEMPLATE_PRESETS,
  buildStarterVideoProject,
  migrateLegacyProjectToTimeline,
  reframeVideoProject,
} from "../src/lib/video-timeline/presets";
import { canExportDesignForSafety } from "../src/lib/design-engine/safety";
import {
  removeBackgroundPixels,
  removeChromaKeyPixels,
} from "../src/lib/video-timeline/bg-remove";

describe("video-timeline schema, ops, presets & migration", () => {
  it("returns exact dimensions for 9:16, 16:9, and 1:1", () => {
    expect(getVideoDimensions("9:16")).toEqual({ width: 1080, height: 1920 });
    expect(getVideoDimensions("16:9")).toEqual({ width: 1920, height: 1080 });
    expect(getVideoDimensions("1:1")).toEqual({ width: 1080, height: 1080 });
  });

  it("builds valid GoonjVideoProject JSON for BLANK + all V1-V12 templates with Devanagari matras", () => {
    expect(VIDEO_TEMPLATE_PRESETS).toHaveLength(13);
    const hindi = "क्षेत्रीय प्रशासन और ज्ञान-विज्ञान ऑडिट त्रुटि रहित";
    for (const preset of VIDEO_TEMPLATE_PRESETS) {
      const proj = buildStarterVideoProject({
        templateId: preset.id,
        ratio: "9:16",
        headline: hindi,
      });
      const parsed = goonjVideoProjectSchema.safeParse(proj);
      expect(parsed.success).toBe(true);
      if (preset.id === "BLANK") {
        expect(proj.clips).toHaveLength(0);
      } else {
        const hl = proj.clips.find((c) => c.id === "headline-1");
        expect(hl?.text).toBe(hindi);
      }
    }
  });

  it("migrates legacy project, scenes, audio, subtitles, and blur boxes", () => {
    const migrated = migrateLegacyProjectToTimeline({
      project: {
        id: "proj-1",
        title: "जयपुर बारिश अपडेट",
        textData: {
          templateCode: "V3",
          aspectRatio: "9:16",
          headline: "जयपुर में तेज़ बारिश",
          voiceoverUrl: "https://res.cloudinary.com/demo/video/upload/v1/voice.mp3",
          musicUrl: "https://res.cloudinary.com/demo/video/upload/v1/music.mp3",
          musicVolume: 0.25,
          subtitles: [{ startSec: 0, endSec: 3, text: "नमस्कार गूंज न्यूज़" }],
        },
        blurKeyframes: [{ xPct: 20, yPct: 20, wPct: 25, hPct: 25, startSec: 1, endSec: 4 }],
      },
      scenes: [
        {
          id: "s1",
          kind: "image",
          originalUrl: "https://res.cloudinary.com/demo/image/upload/sample.jpg",
          durationSec: 6,
          mediaLabel: "file_photo",
        },
      ],
      proxyWidth: 720,
    });

    expect(goonjVideoProjectSchema.safeParse(migrated).success).toBe(true);
    const sceneClip = migrated.clips.find((c) => c.id === "scene-s1");
    expect(sceneClip?.proxyUrl).toContain("/w_720,q_auto,f_auto/");
    expect(sceneClip?.mediaLabel).toBe("file_photo");
    expect(migrated.clips.some((c) => c.kind === "subtitle")).toBe(true);
    expect(migrated.clips.some((c) => c.kind === "blur")).toBe(true);
    expect(migrated.clips.some((c) => c.trackId === "track-voice")).toBe(true);
    expect(migrated.clips.some((c) => c.trackId === "track-music")).toBe(true);
  });

  it("supports trim, split, delete, ripple delete, duplicate, and snapTime", () => {
    const base = buildStarterVideoProject({ templateId: "V1", ratio: "9:16" });
    const split = splitClipAtTime(base, "headline-1", 6);
    const parts = split.clips.filter((c) => c.id.startsWith("headline-1"));
    expect(parts).toHaveLength(2);
    expect(parts[0].durationSec).toBe(6);
    expect(parts[1].startSec).toBe(6);
    expect(parts[1].durationSec).toBe(9);

    const trimmed = trimClip(split, "headline-1", "end", 4);
    expect(trimmed.clips.find((c) => c.id === "headline-1")?.durationSec).toBe(4);

    const dup = duplicateClip(trimmed, "headline-1");
    expect(dup.clips.length).toBe(trimmed.clips.length + 1);

    const rippled = deleteClip(split, "headline-1", true);
    const secondPart = rippled.clips.find((c) => c.id.startsWith("headline-1-part"));
    expect(secondPart?.startSec).toBe(0);

    const snapped = snapTime(5.12, [0, 5, 10], 0.25);
    expect(snapped.snappedSec).toBe(5);
    expect(snapped.snappedTo).toBe(5);
  });

  it("reframes project ratios and builds Cloudinary proxy URLs", () => {
    const base = buildStarterVideoProject({ templateId: "V2", ratio: "9:16" });
    const yt = reframeVideoProject(base, "16:9");
    expect(yt.meta.ratio).toBe("16:9");
    expect(goonjVideoProjectSchema.safeParse(yt).success).toBe(true);

    expect(
      buildCloudinaryProxyUrl(
        "https://res.cloudinary.com/demo/video/upload/v1/clip.mp4",
        720
      )
    ).toBe(
      "https://res.cloudinary.com/demo/video/upload/w_720,vc_h264,ac_aac,f_mp4/v1/clip.mp4"
    );
  });

  it("blocks video export when safety check has a hard block", () => {
    expect(canExportDesignForSafety({ hasHardBlock: true }).allowed).toBe(false);
    expect(canExportDesignForSafety({ hasHardBlock: false }).allowed).toBe(true);
  });

  it("removes green screen, shadowed green, and outer strips without eating subject", () => {
    const w = 40;
    const h = 40;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (y < 2) {
          // Outer brown wooden strip at top
          data[i] = 120;
          data[i + 1] = 85;
          data[i + 2] = 60;
        } else if (x >= 14 && x <= 25 && y >= 12 && y <= 35) {
          // Subject in center (skin + tan/brown jacket)
          data[i] = 175;
          data[i + 1] = 125;
          data[i + 2] = 90;
        } else if (x < 10) {
          // Shadowed green wall
          data[i] = 35;
          data[i + 1] = 58;
          data[i + 2] = 38;
        } else {
          // Lit green wall
          data[i] = 50;
          data[i + 1] = 135;
          data[i + 2] = 65;
        }
        data[i + 3] = 255;
      }
    }

    const removed = removeBackgroundPixels(data, w, h, 0.5);
    expect(removed).toBeGreaterThan(200);

    // Top outer strip & green walls should be transparent
    expect(data[(0 * w + 20) * 4 + 3]).toBe(0);
    expect(data[(20 * w + 5) * 4 + 3]).toBe(0);
    expect(data[(20 * w + 32) * 4 + 3]).toBe(0);

    // Center subject interior must remain opaque
    expect(data[(20 * w + 20) * 4 + 3]).toBe(255);
  });

  it("chokes and despills 2px green fringe on chroma key", () => {
    const w = 12;
    const h = 12;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (x >= 3 && x <= 8 && y >= 3 && y <= 8) {
          // 6x6 subject square
          data[i] = 140;
          data[i + 1] = 120;
          data[i + 2] = 100;
        } else {
          // Green background
          data[i] = 40;
          data[i + 1] = 140;
          data[i + 2] = 50;
        }
        data[i + 3] = 255;
      }
    }

    removeChromaKeyPixels(data, "green", 0.5, w, h);
    // Green background & choked outer fringe are 0 alpha
    expect(data[(1 * w + 1) * 4 + 3]).toBe(0);
    expect(data[(3 * w + 3) * 4 + 3]).toBe(0);
    // Interior of subject stays fully opaque
    expect(data[(5 * w + 5) * 4 + 3]).toBe(255);
  });
});

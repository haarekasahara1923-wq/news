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

describe("video-timeline schema, ops, presets & migration", () => {
  it("returns exact dimensions for 9:16, 16:9, and 1:1", () => {
    expect(getVideoDimensions("9:16")).toEqual({ width: 1080, height: 1920 });
    expect(getVideoDimensions("16:9")).toEqual({ width: 1920, height: 1080 });
    expect(getVideoDimensions("1:1")).toEqual({ width: 1080, height: 1080 });
  });

  it("builds valid GoonjVideoProject JSON for all V1-V12 templates with Devanagari matras", () => {
    expect(VIDEO_TEMPLATE_PRESETS).toHaveLength(12);
    const hindi = "क्षेत्रीय प्रशासन और ज्ञान-विज्ञान ऑडिट त्रुटि रहित";
    for (const preset of VIDEO_TEMPLATE_PRESETS) {
      const proj = buildStarterVideoProject({
        templateId: preset.id,
        ratio: "9:16",
        headline: hindi,
      });
      const parsed = goonjVideoProjectSchema.safeParse(proj);
      expect(parsed.success).toBe(true);
      const hl = proj.clips.find((c) => c.id === "headline-1");
      expect(hl?.text).toBe(hindi);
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
});

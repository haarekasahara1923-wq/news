import { describe, expect, it } from "vitest";
import {
  chromaKeyMatrix,
  clipFilterCss,
  durationAfterSpeedChange,
  liveEffectState,
  mediaBoxStyle,
  motionEffect,
  shapeClipPath,
  textAnimationEffect,
  transitionEffect,
} from "@/lib/video-timeline/effects";
import { makeClip, parseSrt } from "@/lib/video-timeline/clip-tools";
import { detectMediaKind } from "@/lib/upload-client";
import {
  removeBackgroundPixels,
  removeChromaKeyPixels,
} from "@/lib/video-timeline/bg-remove";
import { goonjVideoProjectSchema } from "@/lib/video-timeline/types";
import { buildStarterVideoProject } from "@/lib/video-timeline/presets";

const size = { width: 1080, height: 1920 };

describe("transition / motion / text effects", () => {
  it("is fully hidden at p=0 and identity at p=1 for slide, zoom, blur, spin", () => {
    for (const kind of ["slide", "slide-up", "zoom", "blur", "spin", "flip"] as const) {
      const start = transitionEffect(kind, 0, size);
      const end = transitionEffect(kind, 1, size);
      expect(start.opacity).toBe(0);
      expect(end).toMatchObject({
        opacity: 1,
        tx: 0,
        ty: 0,
        scale: 1,
        rotate: 0,
        rotateY: 0,
        blur: 0,
        reveal: 1,
      });
    }
  });

  it("wipe reveals from 0 to 1", () => {
    expect(transitionEffect("wipe", 0, size).reveal).toBe(0);
    expect(transitionEffect("wipe", 1, size).reveal).toBe(1);
  });

  it("zoom-in motion grows over the clip duration", () => {
    expect(motionEffect("zoom-in", 0, 4, size).scale).toBe(1);
    expect(motionEffect("zoom-in", 4, 4, size).scale).toBeCloseTo(1.2);
    expect(motionEffect("none", 2, 4, size).scale).toBe(1);
  });

  it("text animations settle to identity after the entrance", () => {
    for (const a of ["fade", "slide", "pop", "bounce", "zoom", "blur", "rise"] as const) {
      const done = textAnimationEffect(a, 5);
      expect(done.opacity).toBe(1);
      expect(done.scale).toBeCloseTo(1);
      expect(done.blur).toBe(0);
      expect(Math.abs(done.ty)).toBeLessThan(0.001);
    }
  });

  it("builds a css filter string from preset + sliders", () => {
    const base = buildStarterVideoProject({}).clips[0];
    const css = clipFilterCss({
      ...base,
      filterPreset: "bw",
      brightness: 1.2,
      effectBlur: 3,
    });
    expect(css).toContain("grayscale(1)");
    expect(css).toContain("brightness(1.2)");
    expect(css).toContain("blur(3px)");
    expect(clipFilterCss({ ...base, filterPreset: "none" })).toBe("");
  });

  it("chroma key matrix has 20 values", () => {
    expect(chromaKeyMatrix("green", 0.5).trim().split(/\s+/)).toHaveLength(20);
    expect(chromaKeyMatrix("blue", 1).trim().split(/\s+/)).toHaveLength(20);
  });
});

describe("background removal", () => {
  it("removes an edge-connected plain background but keeps the subject", () => {
    const w = 10;
    const h = 10;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const subject = x >= 3 && x <= 6 && y >= 3 && y <= 6;
        // white background, red subject with a white "eye" in the middle
        const eye = x >= 4 && x <= 5 && y >= 4 && y <= 5;
        const [r, g, b] = subject && !eye ? [200, 20, 20] : [255, 255, 255];
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
        data[i + 3] = 255;
      }
    }
    const removed = removeBackgroundPixels(data, w, h, 0.1);
    const alphaAt = (x: number, y: number) => data[(y * w + x) * 4 + 3];
    expect(removed).toBe(w * h - 16); // everything except 4x4 subject block
    expect(alphaAt(0, 0)).toBe(0);
    expect(alphaAt(9, 9)).toBe(0);
    expect(alphaAt(3, 3)).toBeGreaterThan(0); // subject kept
    expect(alphaAt(4, 4)).toBe(255); // enclosed white "eye" is not removed
  });

  it("removes green-screen pixels while keeping foreground subject opaque", () => {
    // 2 pixels: [bright green, red subject]
    const data = new Uint8ClampedArray([
      10, 230, 15, 255,
      200, 40, 40, 255,
    ]);
    const removed = removeChromaKeyPixels(data, "green", 0.5);
    expect(removed).toBe(1);
    expect(data[3]).toBe(0); // green pixel transparent
    expect(data[7]).toBe(255); // subject pixel stays opaque
  });
});

describe("project schema backwards compatibility", () => {
  it("still parses starter projects and accepts the new optional fields", () => {
    const starter = buildStarterVideoProject({});
    const parsed = goonjVideoProjectSchema.parse(starter);
    const withFx = goonjVideoProjectSchema.parse({
      ...parsed,
      meta: { ...parsed.meta, backgroundImage: "https://x/y.png" },
      clips: parsed.clips.map((c) => ({
        ...c,
        transitionIn: "spin",
        transitionOut: "wipe",
        motion: "pulse",
        filterPreset: "vivid",
        chromaKey: "green",
        textEffect: "glow",
        textAnimation: "bounce",
      })),
    });
    expect(withFx.clips[0].motion).toBe("pulse");
    expect(withFx.meta.backgroundImage).toBe("https://x/y.png");
  });
});

describe("VN-style tools (SRT, speed, shapes, live FX)", () => {
  it("parses SRT and WebVTT cues", () => {
    const srt = `1\n00:00:01,000 --> 00:00:03,500\nBreaking News\n\n2\n00:00:04.000 --> 00:00:06.000\n<b>Jaipur</b> Update`;
    const cues = parseSrt(srt);
    expect(cues).toHaveLength(2);
    expect(cues[0]).toEqual({ startSec: 1, endSec: 3.5, text: "Breaking News" });
    expect(cues[1]).toEqual({ startSec: 4, endSec: 6, text: "Jaipur Update" });
  });

  it("recomputes clip duration when speed changes", () => {
    expect(durationAfterSpeedChange(10, 1, 2)).toBe(5);
    expect(durationAfterSpeedChange(10, 2, 0.5)).toBe(40);
  });

  it("builds shape clip paths, media box styles, and live effects", () => {
    expect(shapeClipPath("star")).toContain("polygon(");
    expect(shapeClipPath("circle")).toContain("ellipse(");
    const clip = makeClip({
      id: "s1",
      trackId: "track-overlay",
      kind: "image",
      maskShape: "heart",
      borderWidth: 4,
      borderColor: "#fff",
    });
    expect(mediaBoxStyle(clip).clipPath).toContain("polygon(");
    expect(liveEffectState("vhs", 1, 30).scanlines).toBe(true);
    expect(liveEffectState("strobe", 0.05, 1).opacityMul).toBe(1);
  });

  it("detects audio, video, and image files even when MIME type is missing", () => {
    const mp3 = new File(["x"], "bgm.mp3", { type: "" });
    const m4a = new File(["x"], "voice.M4A", { type: "application/octet-stream" });
    const mp4 = new File(["x"], "clip.mp4", { type: "" });
    const png = new File(["x"], "thumb.png", { type: "" });
    expect(detectMediaKind(mp3)).toBe("audio");
    expect(detectMediaKind(m4a)).toBe("audio");
    expect(detectMediaKind(mp4)).toBe("video");
    expect(detectMediaKind(png)).toBe("image");
  });
});

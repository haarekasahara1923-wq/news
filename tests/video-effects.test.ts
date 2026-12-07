import { describe, expect, it } from "vitest";
import {
  chromaKeyMatrix,
  clipFilterCss,
  motionEffect,
  textAnimationEffect,
  transitionEffect,
} from "@/lib/video-timeline/effects";
import { removeBackgroundPixels } from "@/lib/video-timeline/bg-remove";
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

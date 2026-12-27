import { describe, expect, it } from "vitest";
import { removeBackgroundPixels } from "@/lib/video-timeline/bg-remove";

function makeSolidImage(w: number, h: number, r: number, g: number, b: number) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = r;
    data[i * 4 + 1] = g;
    data[i * 4 + 2] = b;
    data[i * 4 + 3] = 255;
  }
  return data;
}

describe("Universal Background Remover (bg-remove)", () => {
  it("removes multi-tone non-green/non-blue backgrounds while preserving center subject", () => {
    const w = 60;
    const h = 60;
    const data = makeSolidImage(w, h, 235, 230, 220); // warm off-white wall
    // Left side has a darker grey shadow band
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < 18; x++) {
        const i = (y * w + x) * 4;
        data[i] = 175;
        data[i + 1] = 175;
        data[i + 2] = 180;
      }
    }
    // Center subject (bright red jacket, 20x30)
    for (let y = 20; y < 50; y++) {
      for (let x = 22; x < 42; x++) {
        const i = (y * w + x) * 4;
        data[i] = 210;
        data[i + 1] = 35;
        data[i + 2] = 35;
      }
    }

    const removed = removeBackgroundPixels(data, w, h, 0.5);
    expect(removed).toBeGreaterThan(2000);
    // Top-left shadow wall removed
    expect(data[(2 * w + 2) * 4 + 3]).toBe(0);
    // Top-right warm wall removed
    expect(data[(2 * w + 55) * 4 + 3]).toBe(0);
    // Center subject preserved
    expect(data[(35 * w + 32) * 4 + 3]).toBe(255);
  });

  it("eliminates small disconnected noise islands to prevent blinking patches", () => {
    const w = 60;
    const h = 60;
    const data = makeSolidImage(w, h, 240, 240, 240);
    // Main subject in center
    for (let y = 20; y < 50; y++) {
      for (let x = 20; x < 40; x++) {
        const i = (y * w + x) * 4;
        data[i] = 30;
        data[i + 1] = 60;
        data[i + 2] = 180;
      }
    }
    // Small 2x2 isolated noise island in top-left corner
    for (let y = 5; y < 7; y++) {
      for (let x = 5; x < 7; x++) {
        const i = (y * w + x) * 4;
        data[i] = 40;
        data[i + 1] = 40;
        data[i + 2] = 40;
      }
    }

    removeBackgroundPixels(data, w, h, 0.4);
    // Noise island removed
    expect(data[(5 * w + 5) * 4 + 3]).toBe(0);
    // Main subject preserved
    expect(data[(35 * w + 30) * 4 + 3]).toBe(255);
  });
});

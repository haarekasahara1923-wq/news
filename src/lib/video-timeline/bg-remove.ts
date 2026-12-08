/**
 * Client-side background & chroma-key removal for images.
 *
 * Supports:
 * - "auto": Flood-fills edge-connected plain backgrounds outward-inward.
 * - "green" / "blue": Removes green-screen / blue-screen pixels across the
 *   entire image using smooth hue/saturation dominance + despill, without
 *   blacking out the image.
 */

export type RGB = [number, number, number];
export type BgRemoveMode = "auto" | "green" | "blue";

export function estimateBorderColor(
  data: Uint8ClampedArray,
  width: number,
  height: number
): RGB {
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  const push = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    rs.push(data[i]);
    gs.push(data[i + 1]);
    bs.push(data[i + 2]);
  };
  const step = Math.max(1, Math.floor(Math.max(width, height) / 200));
  for (let x = 0; x < width; x += step) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y += step) {
    push(0, y);
    push(width - 1, y);
  }
  const median = (a: number[]) => {
    const s = [...a].sort((p, q) => p - q);
    return s[Math.floor(s.length / 2)] ?? 0;
  };
  return [median(rs), median(gs), median(bs)];
}

/**
 * Pure pixel pass (testable without a canvas). Mutates `data` in place and
 * returns the number of pixels made transparent.
 * `tolerance` is 0..1 (fraction of the max RGB distance).
 */
export function removeBackgroundPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance: number,
  keyColor?: RGB
): number {
  const key = keyColor ?? estimateBorderColor(data, width, height);
  const maxDist = Math.sqrt(3 * 255 * 255);
  const limit = Math.min(1, Math.max(0, tolerance)) * maxDist;
  const limitSq = limit * limit;

  const matches = (idx: number) => {
    const dr = data[idx * 4] - key[0];
    const dg = data[idx * 4 + 1] - key[1];
    const db = data[idx * 4 + 2] - key[2];
    return dr * dr + dg * dg + db * db <= limitSq;
  };

  const total = width * height;
  const removed = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const seed = (x: number, y: number) => {
    const idx = y * width + x;
    if (!removed[idx] && matches(idx)) {
      removed[idx] = 1;
      queue[tail++] = idx;
    }
  };
  for (let x = 0; x < width; x++) {
    seed(x, 0);
    seed(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    seed(0, y);
    seed(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % width;
    const y = (idx - x) / width;
    if (x > 0) {
      const n = idx - 1;
      if (!removed[n] && matches(n)) {
        removed[n] = 1;
        queue[tail++] = n;
      }
    }
    if (x < width - 1) {
      const n = idx + 1;
      if (!removed[n] && matches(n)) {
        removed[n] = 1;
        queue[tail++] = n;
      }
    }
    if (y > 0) {
      const n = idx - width;
      if (!removed[n] && matches(n)) {
        removed[n] = 1;
        queue[tail++] = n;
      }
    }
    if (y < height - 1) {
      const n = idx + width;
      if (!removed[n] && matches(n)) {
        removed[n] = 1;
        queue[tail++] = n;
      }
    }
  }

  const edge: number[] = [];
  for (let idx = 0; idx < total; idx++) {
    if (removed[idx]) continue;
    const x = idx % width;
    const y = (idx - x) / width;
    if (
      (x > 0 && removed[idx - 1]) ||
      (x < width - 1 && removed[idx + 1]) ||
      (y > 0 && removed[idx - width]) ||
      (y < height - 1 && removed[idx + width])
    ) {
      edge.push(idx);
    }
  }
  for (let idx = 0; idx < total; idx++) {
    if (removed[idx]) data[idx * 4 + 3] = 0;
  }
  for (const idx of edge) {
    data[idx * 4 + 3] = Math.min(data[idx * 4 + 3], 150);
  }
  return tail;
}

/**
 * Removes green-screen or blue-screen pixels smoothly with colour despill.
 * `strength` is 0..1 (default ~0.5). Returns count of keyed pixels.
 */
export function removeChromaKeyPixels(
  data: Uint8ClampedArray,
  key: "green" | "blue",
  strength = 0.5
): number {
  const s = Math.min(1, Math.max(0.05, strength));
  // Lower threshold when strength is higher
  const minDiff = Math.round(52 - s * 40); // 12..50
  const featherSpan = 26;
  let removed = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const primary = key === "green" ? g : b;
    const otherMax = key === "green" ? Math.max(r, b) : Math.max(r, g);
    const diff = primary - otherMax;

    if (diff > minDiff && primary > 45) {
      if (diff >= minDiff + featherSpan) {
        data[i + 3] = 0;
      } else {
        const keep = 1 - (diff - minDiff) / featherSpan;
        data[i + 3] = Math.round(data[i + 3] * Math.max(0, Math.min(1, keep)));
        // Despill fringe
        if (key === "green") data[i + 1] = Math.min(g, otherMax + 4);
        else data[i + 2] = Math.min(b, otherMax + 4);
      }
      removed++;
    }
  }
  return removed;
}

async function loadImageCorsSafe(url: string): Promise<{
  img: HTMLImageElement;
  revoke?: () => void;
}> {
  if (url.startsWith("data:") || url.startsWith("blob:")) {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not load image"));
      el.src = url;
    });
    return { img };
  }

  try {
    const resp = await fetch(url, { mode: "cors", cache: "no-store" });
    if (resp.ok) {
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => {
          URL.revokeObjectURL(objUrl);
          reject(new Error("Could not decode image"));
        };
        el.src = objUrl;
      });
      return { img, revoke: () => URL.revokeObjectURL(objUrl) };
    }
  } catch {
    // Fall back to direct crossOrigin image load
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = "anonymous";
    el.onload = () => resolve(el);
    el.onerror = () =>
      reject(new Error("Could not load image (blocked by CORS or invalid URL)"));
    el.src = url;
  });
  return { img };
}

export async function removeBackgroundFromUrl(
  url: string,
  tolerance: number,
  maxSide = 1800,
  mode: BgRemoveMode = "auto"
): Promise<Blob> {
  const { img, revoke } = await loadImageCorsSafe(url);
  try {
    const ratio = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * ratio));
    const h = Math.max(1, Math.round(img.naturalHeight * ratio));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is not available in this browser");
    ctx.drawImage(img, 0, 0, w, h);
    const imageData = ctx.getImageData(0, 0, w, h);

    const removedCount =
      mode === "green" || mode === "blue"
        ? removeChromaKeyPixels(imageData.data, mode, tolerance)
        : removeBackgroundPixels(imageData.data, w, h, tolerance);

    if (removedCount === 0) {
      throw new Error(
        mode === "auto"
          ? "No plain background found around the edges. Try a higher tolerance or Green/Blue Screen."
          : `No ${mode} screen pixels detected. Try increasing strength.`
      );
    }
    ctx.putImageData(imageData, 0, 0);
    return await new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) =>
          blob ? resolve(blob) : reject(new Error("Could not encode PNG")),
        "image/png"
      );
    });
  } finally {
    revoke?.();
  }
}

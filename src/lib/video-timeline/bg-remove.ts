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

let scratchTotal = 0;
let scratchVisited = new Uint8Array(0);
let scratchQueue = new Int32Array(0);
let scratchComp = new Int32Array(0);
let scratchPass1 = new Uint8Array(0);
let scratchPass2 = new Uint8Array(0);

function ensureScratch(total: number) {
  if (total > scratchTotal) {
    scratchTotal = total;
    scratchVisited = new Uint8Array(total);
    scratchQueue = new Int32Array(total);
    scratchComp = new Int32Array(total);
    scratchPass1 = new Uint8Array(total);
    scratchPass2 = new Uint8Array(total);
  }
  return {
    visited: scratchVisited,
    queue: scratchQueue,
    comp: scratchComp,
    pass1: scratchPass1,
    pass2: scratchPass2,
  };
}

/**
 * Remove small disconnected opaque islands (noise / glare patches) surrounded by
 * transparent background while preserving the main subject.
 */
function removeSmallOpaqueIslands(
  data: Uint8ClampedArray,
  width: number,
  height: number
): number {
  const total = width * height;
  if (total < 64) return 0;
  const { visited, queue, comp } = ensureScratch(total);
  visited.fill(0, 0, total);
  const minIslandPx = Math.max(8, Math.min(80, Math.round(total * 0.0008)));
  let removed = 0;

  for (let start = 0; start < total; start++) {
    if (visited[start] || data[start * 4 + 3] <= 20) continue;
    let qh = 0;
    let qt = 0;
    visited[start] = 1;
    queue[qt++] = start;
    comp[0] = start;
    let compLen = 1;

    while (qh < qt) {
      const idx = queue[qh++];
      const x = idx % width;
      const y = (idx - x) / width;
      if (x > 0) {
        const n = idx - 1;
        if (!visited[n] && data[n * 4 + 3] > 20) {
          visited[n] = 1;
          queue[qt++] = n;
          comp[compLen++] = n;
        }
      }
      if (x < width - 1) {
        const n = idx + 1;
        if (!visited[n] && data[n * 4 + 3] > 20) {
          visited[n] = 1;
          queue[qt++] = n;
          comp[compLen++] = n;
        }
      }
      if (y > 0) {
        const n = idx - width;
        if (!visited[n] && data[n * 4 + 3] > 20) {
          visited[n] = 1;
          queue[qt++] = n;
          comp[compLen++] = n;
        }
      }
      if (y < height - 1) {
        const n = idx + width;
        if (!visited[n] && data[n * 4 + 3] > 20) {
          visited[n] = 1;
          queue[qt++] = n;
          comp[compLen++] = n;
        }
      }
    }

    if (compLen < minIslandPx) {
      for (let k = 0; k < compLen; k++) {
        data[comp[k] * 4 + 3] = 0;
      }
      removed += compLen;
    }
  }
  return removed;
}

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
  const tol = Math.min(1, Math.max(0, tolerance));

  // Sample outer border + inset 10%/20% bands so dark/wooden outer edges
  // don't hide a green/blue wall behind the speaker.
  if (!keyColor) {
    let greenHits = 0;
    let blueHits = 0;
    let borderSamples = 0;
    const sampleStep = Math.max(1, Math.floor(Math.max(width, height) / 100));
    const checkPx = (x: number, y: number) => {
      const cx = Math.max(0, Math.min(width - 1, x));
      const cy = Math.max(0, Math.min(height - 1, y));
      const i = (cy * width + cx) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      borderSamples++;
      if (g > r + 6 && g > b + 4 && g > 24) greenHits++;
      if (b > r + 6 && b > g + 4 && b > 24) blueHits++;
    };
    const insetX1 = Math.round(width * 0.1);
    const insetX2 = Math.round(width * 0.9);
    const insetY1 = Math.round(height * 0.1);
    for (let x = 0; x < width; x += sampleStep) {
      checkPx(x, 0);
      checkPx(x, insetY1);
      checkPx(x, height - 1);
    }
    for (let y = 0; y < height; y += sampleStep) {
      checkPx(0, y);
      checkPx(insetX1, y);
      checkPx(insetX2, y);
      checkPx(width - 1, y);
    }
    if (greenHits > borderSamples * 0.04 || blueHits > borderSamples * 0.04) {
      const keyName = greenHits >= blueHits ? "green" : "blue";
      const removedChroma = removeChromaKeyPixels(
        data,
        keyName,
        Math.min(0.95, Math.max(0.25, tol)),
        width,
        height
      );
      // Clean up non-green/non-blue outer border strips (silver wall glare, ceiling slats, door frames)
      // strictly within the outer 22% left/right and 18% top margins so the subject is never touched.
      const total = width * height;
      const { visited, queue: q } = ensureScratch(total);
      visited.fill(0, 0, total);
      let qh = 0;
      let qt = 0;
      const marginX = Math.round(width * 0.22);
      const marginY = Math.round(height * 0.18);
      const maxEdgeDistSq = (48 + tol * 44) ** 2;
      const trySeed = (sx: number, sy: number) => {
        const idx = sy * width + sx;
        if (visited[idx] || data[idx * 4 + 3] <= 20) return;
        visited[idx] = 1;
        q[qt++] = idx;
      };
      for (let x = 0; x < width; x++) trySeed(x, 0);
      for (let y = 0; y < Math.round(height * 0.92); y++) {
        trySeed(0, y);
        trySeed(width - 1, y);
      }
      // Catch silver/grey/white wall glare inside outer 22% margins with wide, stable bounds
      // so frame-to-frame H.264 noise never toggles pixels on/off (no blinking).
      let extraRemoved = 0;
      for (let y = 0; y < Math.round(height * 0.92); y++) {
        for (let x = 0; x < width; x++) {
          if (x >= marginX && x <= width - marginX && y >= marginY) continue;
          const idx = y * width + x;
          const off = idx * 4;
          if (data[off + 3] <= 20) continue;
          const r = data[off];
          const g = data[off + 1];
          const b = data[off + 2];
          const mx = Math.max(r, g, b);
          const mn = Math.min(r, g, b);
          // Silver/grey/white glare or pale bluish wall (not warm skin/tan jacket where r - b > 35)
          if (mx > 85 && mx - mn < 65 && r - b < 35) {
            data[off + 3] = 0;
            visited[idx] = 1;
            extraRemoved++;
          }
        }
      }
      while (qh < qt) {
        const idx = q[qh++];
        const x = idx % width;
        const y = (idx - x) / width;
        const off = idx * 4;
        const r = data[off];
        const g = data[off + 1];
        const b = data[off + 2];
        data[off + 3] = 0;
        extraRemoved++;
        const neighbors = [
          x > 0 ? idx - 1 : -1,
          x < width - 1 ? idx + 1 : -1,
          y > 0 ? idx - width : -1,
          y < height - 1 ? idx + width : -1,
        ];
        for (const n of neighbors) {
          if (n < 0 || visited[n] || data[n * 4 + 3] <= 20) continue;
          const nx = n % width;
          const ny = (n - nx) / width;
          if (nx >= marginX && nx <= width - marginX && ny >= marginY) continue;
          const noff = n * 4;
          const dr = data[noff] - r;
          const dg = data[noff + 1] - g;
          const db = data[noff + 2] - b;
          if (dr * dr + dg * dg + db * db <= maxEdgeDistSq) {
            visited[n] = 1;
            q[qt++] = n;
          }
        }
      }
      // Despeckle isolated 1-2px noise islands & small disconnected patches
      for (let y = 1; y < Math.round(height * 0.92) - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
          if (x >= marginX && x <= width - marginX && y >= marginY) continue;
          const idx = y * width + x;
          if (data[idx * 4 + 3] <= 20) continue;
          let solidNeighbors = 0;
          if (data[(idx - 1) * 4 + 3] > 20) solidNeighbors++;
          if (data[(idx + 1) * 4 + 3] > 20) solidNeighbors++;
          if (data[(idx - width) * 4 + 3] > 20) solidNeighbors++;
          if (data[(idx + width) * 4 + 3] > 20) solidNeighbors++;
          if (solidNeighbors <= 2) {
            data[idx * 4 + 3] = 0;
            extraRemoved++;
          }
        }
      }
      extraRemoved += removeSmallOpaqueIslands(data, width, height);
      return removedChroma + extraRemoved;
    }
  }

  // Perceptual YCbCr multi-palette flood-fill for ANY non-green/non-blue background
  // (white, dark, grey, room walls, gradients, multi-tone scenes).
  const toYCbCr = (r: number, g: number, b: number) => {
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    return [y, cb, cr] as const;
  };

  const palette: Array<readonly [number, number, number]> = [];
  const addSample = (x: number, y: number) => {
    const off = (y * width + x) * 4;
    if (data[off + 3] <= 20) return;
    const sample = toYCbCr(data[off], data[off + 1], data[off + 2]);
    for (const p of palette) {
      const dy = sample[0] - p[0];
      const dcb = sample[1] - p[1];
      const dcr = sample[2] - p[2];
      if (dy * dy + dcb * dcb + dcr * dcr < 18 * 18) return;
    }
    if (palette.length < 16) palette.push(sample);
  };

  if (keyColor) {
    palette.push(toYCbCr(key[0], key[1], key[2]));
  } else {
    const step = Math.max(1, Math.floor(Math.max(width, height) / 32));
    const maxSampleY = Math.max(1, Math.round(height * 0.88));
    for (let x = 0; x < width; x += step) addSample(x, 0);
    for (let y = 0; y < maxSampleY; y += step) {
      addSample(0, y);
      addSample(width - 1, y);
    }
    if (palette.length === 0) {
      palette.push(toYCbCr(key[0], key[1], key[2]));
    }
  }

  const limit = tol * 95 + 14;
  const limitSq = limit * limit;
  const wideLimitSq = (limit * 1.65) ** 2;
  const localStepSq = (26 + tol * 28) ** 2;

  const minPaletteDistSq = (py: number, pcb: number, pcr: number) => {
    let best = Infinity;
    for (let i = 0; i < palette.length; i++) {
      const p = palette[i];
      const dy = (py - p[0]) * 0.85;
      const dcb = (pcb - p[1]) * 1.45;
      const dcr = (pcr - p[2]) * 1.45;
      const d = dy * dy + dcb * dcb + dcr * dcr;
      if (d < best) best = d;
    }
    return best;
  };

  const matchesSeed = (idx: number) => {
    const off = idx * 4;
    const [py, pcb, pcr] = toYCbCr(data[off], data[off + 1], data[off + 2]);
    return minPaletteDistSq(py, pcb, pcr) <= limitSq;
  };

  const matchesNeighbor = (idx: number, fromOff: number) => {
    const off = idx * 4;
    const [py, pcb, pcr] = toYCbCr(data[off], data[off + 1], data[off + 2]);
    const pDist = minPaletteDistSq(py, pcb, pcr);
    if (pDist <= limitSq) return true;
    if (pDist > wideLimitSq) return false;
    const dr = data[off] - data[fromOff];
    const dg = data[off + 1] - data[fromOff + 1];
    const db = data[off + 2] - data[fromOff + 2];
    return dr * dr + dg * dg + db * db <= localStepSq;
  };

  const total = width * height;
  const { pass1: removed, queue } = ensureScratch(total);
  removed.fill(0, 0, total);
  let head = 0;
  let tail = 0;

  const seed = (x: number, y: number) => {
    const idx = y * width + x;
    if (!removed[idx] && matchesSeed(idx)) {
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
    const fromOff = idx * 4;
    if (x > 0) {
      const n = idx - 1;
      if (!removed[n] && matchesNeighbor(n, fromOff)) {
        removed[n] = 1;
        queue[tail++] = n;
      }
    }
    if (x < width - 1) {
      const n = idx + 1;
      if (!removed[n] && matchesNeighbor(n, fromOff)) {
        removed[n] = 1;
        queue[tail++] = n;
      }
    }
    if (y > 0) {
      const n = idx - width;
      if (!removed[n] && matchesNeighbor(n, fromOff)) {
        removed[n] = 1;
        queue[tail++] = n;
      }
    }
    if (y < height - 1) {
      const n = idx + width;
      if (!removed[n] && matchesNeighbor(n, fromOff)) {
        removed[n] = 1;
        queue[tail++] = n;
      }
    }
  }

  for (let idx = 0; idx < total; idx++) {
    if (removed[idx]) data[idx * 4 + 3] = 0;
  }

  // Soft 1px edge feathering on remaining subject boundary
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (removed[idx]) continue;
      if (
        (x > 0 && removed[idx - 1]) ||
        (x < width - 1 && removed[idx + 1]) ||
        (y > 0 && removed[idx - width]) ||
        (y < height - 1 && removed[idx + width])
      ) {
        data[idx * 4 + 3] = Math.min(data[idx * 4 + 3], 170);
      }
    }
  }

  const islandRemoved = removeSmallOpaqueIslands(data, width, height);
  return tail + islandRemoved;
}

/**
 * Removes green-screen or blue-screen pixels smoothly with colour despill.
 * `strength` is 0..1 (default ~0.5). Returns count of keyed pixels.
 */
export function removeChromaKeyPixels(
  data: Uint8ClampedArray,
  key: "green" | "blue",
  strength = 0.5,
  width?: number,
  height?: number
): number {
  const s = Math.min(1, Math.max(0.05, strength));
  // Tuned for shadowed green/blue walls & top shadow bands without touching skin/tan clothes:
  // at strength 0.5 -> minDiff ~9; at 0.35 -> ~12; at 0.8 -> ~4.
  const minDiff = Math.round(17 - s * 15); // 2..16
  const featherSpan = 9;
  let removed = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const primary = key === "green" ? g : b;
    const otherMax = key === "green" ? Math.max(r, b) : Math.max(r, g);
    const otherAvg = key === "green" ? (r + b) * 0.5 : (r + g) * 0.5;
    const strictDiff = primary - otherMax;
    const chromaExcess = primary - otherAvg;
    const score = strictDiff * 0.55 + chromaExcess * 0.45;

    if (strictDiff > 2 && score > minDiff && primary > 14) {
      if (score >= minDiff + featherSpan) {
        data[i + 3] = 0;
      } else {
        const keep = 1 - (score - minDiff) / featherSpan;
        data[i + 3] = Math.round(
          data[i + 3] * Math.max(0, Math.min(1, keep * 0.85))
        );
        // Strong despill on semi-transparent edge pixels
        if (key === "green") data[i + 1] = Math.min(g, Math.round(otherAvg));
        else data[i + 2] = Math.min(b, Math.round(otherAvg));
      }
      removed++;
    } else if (strictDiff > 0 && primary > 16 && score > minDiff * 0.35) {
      // Spill neutralization on fringe pixels
      if (key === "green") {
        data[i + 1] = Math.min(g, Math.round(otherAvg + 2));
      } else {
        data[i + 2] = Math.min(b, Math.round(otherAvg + 2));
      }
    }
  }

  // Pass 2: 2px spatial edge choke & feather on pixels touching transparent background.
  // Eliminates both the 1px H.264 compression fringe and the semi-transparent dark/green shadow halo.
  if (width && height && width * height * 4 === data.length) {
    const total = width * height;
    const { pass1: pass1Bg, pass2: pass2Bg } = ensureScratch(total);
    pass1Bg.fill(0, 0, total);
    for (let idx = 0; idx < total; idx++) {
      if (data[idx * 4 + 3] <= 40) {
        pass1Bg[idx] = 1;
        data[idx * 4 + 3] = 0;
      }
    }

    pass2Bg.set(pass1Bg.subarray(0, total));
    // 2A: Choke outermost 1px fringe that touches background and has any green/blue bias or partial alpha
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (pass1Bg[idx]) continue;
        const touchesBg =
          (x > 0 && pass1Bg[idx - 1]) ||
          (x < width - 1 && pass1Bg[idx + 1]) ||
          (y > 0 && pass1Bg[idx - width]) ||
          (y < height - 1 && pass1Bg[idx + width]);
        if (!touchesBg) continue;

        const off = idx * 4;
        const r = data[off];
        const g = data[off + 1];
        const b = data[off + 2];
        const primary = key === "green" ? g : b;
        const otherAvg = key === "green" ? (r + b) * 0.5 : (r + g) * 0.5;
        if (data[off + 3] < 230 || primary >= otherAvg - 4) {
          data[off + 3] = 0;
          pass2Bg[idx] = 1;
        }
      }
    }

    // 2B: Soften & despill the new 1px inner edge for a clean, shadow-free transition
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (pass2Bg[idx]) continue;
        const touchesBg =
          (x > 0 && pass2Bg[idx - 1]) ||
          (x < width - 1 && pass2Bg[idx + 1]) ||
          (y > 0 && pass2Bg[idx - width]) ||
          (y < height - 1 && pass2Bg[idx + width]);
        if (!touchesBg) continue;

        const off = idx * 4;
        const r = data[off];
        const g = data[off + 1];
        const b = data[off + 2];
        const primary = key === "green" ? g : b;
        const otherAvg = key === "green" ? (r + b) * 0.5 : (r + g) * 0.5;
        if (primary > otherAvg - 4) {
          if (key === "green") data[off + 1] = Math.min(g, Math.round(otherAvg - 2));
          else data[off + 2] = Math.min(b, Math.round(otherAvg - 2));
          data[off + 3] = Math.round(data[off + 3] * 0.55);
        }
      }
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

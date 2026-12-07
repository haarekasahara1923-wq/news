import type { TimelineClip } from "./types";

export interface SrtCue {
  startSec: number;
  endSec: number;
  text: string;
}

function parseTimestamp(raw: string): number | null {
  const m = raw
    .trim()
    .match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/);
  if (!m) return null;
  const h = Number(m[1] ?? 0);
  const min = Number(m[2]);
  const s = Number(m[3]);
  const ms = Number((m[4] ?? "0").padEnd(3, "0"));
  return h * 3600 + min * 60 + s + ms / 1000;
}

/** Parses SRT (and simple WebVTT) subtitle text into cues. */
export function parseSrt(input: string): SrtCue[] {
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const blocks = text.split(/\n{2,}/);
  const cues: SrtCue[] = [];
  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trim());
    const idx = lines.findIndex((l) => l.includes("-->"));
    if (idx === -1) continue;
    const [a, b] = lines[idx].split("-->");
    const start = parseTimestamp(a ?? "");
    const end = parseTimestamp((b ?? "").trim().split(/\s+/)[0] ?? "");
    if (start === null || end === null || end <= start) continue;
    const body = lines
      .slice(idx + 1)
      .filter(Boolean)
      .join("\n")
      .replace(/<[^>]+>/g, "")
      .trim();
    if (!body) continue;
    cues.push({ startSec: start, endSec: end, text: body });
  }
  return cues;
}

/** Builds a complete clip with safe defaults; override anything via `patch`. */
export function makeClip(
  patch: Partial<TimelineClip> & Pick<TimelineClip, "id" | "trackId" | "kind">
): TimelineClip {
  return {
    name: "Clip",
    startSec: 0,
    durationSec: 3,
    sourceUrl: "",
    proxyUrl: "",
    cloudinaryPublicId: "",
    trimInSec: 0,
    trimOutSec: 0,
    speed: 1,
    volume: 1,
    fadeInSec: 0,
    fadeOutSec: 0,
    autoDucking: false,
    fitMode: "fill",
    focalPoint: { x: 0.5, y: 0.5 },
    transform: {
      x: 0,
      y: 0,
      width: 400,
      height: 400,
      scale: 1,
      rotation: 0,
      opacity: 1,
    },
    keyframes: [],
    transitionIn: "none",
    transitionOut: "none",
    text: "",
    fontFamily: "Noto Sans Devanagari",
    fontSize: 42,
    fill: "#FFFFFF",
    bgColor: "",
    align: "center",
    textAnimation: "none",
    mediaLabel: "none",
    blurRadius: 18,
    locked: false,
    hidden: false,
    ...patch,
  };
}

import type {
  ClipMotion,
  FilterPreset,
  LiveEffect,
  TextAnimation,
  TextEffect,
  TimelineClip,
  TransitionKind,
} from "./types";

export const FILTER_PRESETS: Array<{
  id: FilterPreset;
  label: string;
  css: string;
}> = [
  { id: "none", label: "None", css: "" },
  { id: "vivid", label: "Vivid", css: "saturate(1.5) contrast(1.1)" },
  { id: "warm", label: "Warm", css: "sepia(0.25) saturate(1.2) hue-rotate(-8deg)" },
  { id: "cool", label: "Cool", css: "saturate(1.1) hue-rotate(12deg) brightness(1.03)" },
  { id: "vintage", label: "Vintage", css: "sepia(0.55) contrast(0.95) brightness(1.05)" },
  { id: "bw", label: "B&W", css: "grayscale(1) contrast(1.1)" },
  { id: "sepia", label: "Sepia", css: "sepia(0.9)" },
  { id: "dramatic", label: "Dramatic", css: "contrast(1.35) saturate(1.2) brightness(0.92)" },
  { id: "fade", label: "Faded", css: "contrast(0.85) brightness(1.1) saturate(0.85)" },
  { id: "cinematic", label: "Cinematic", css: "contrast(1.2) saturate(1.1) sepia(0.15) hue-rotate(-6deg) brightness(0.95)" },
  { id: "noir", label: "Noir", css: "grayscale(1) contrast(1.5) brightness(0.9)" },
  { id: "pastel", label: "Pastel", css: "saturate(0.75) brightness(1.15) contrast(0.9)" },
  { id: "neon", label: "Neon", css: "saturate(2) contrast(1.2) hue-rotate(15deg)" },
  { id: "golden", label: "Golden hour", css: "sepia(0.35) saturate(1.4) brightness(1.08) hue-rotate(-12deg)" },
  { id: "moody", label: "Moody", css: "contrast(1.25) saturate(0.8) brightness(0.85) hue-rotate(8deg)" },
  { id: "retro", label: "Retro", css: "sepia(0.4) contrast(1.1) saturate(1.3) hue-rotate(-18deg)" },
  { id: "sunset", label: "Sunset", css: "sepia(0.3) saturate(1.6) hue-rotate(-25deg) brightness(1.05)" },
];

export const TRANSITION_OPTIONS: Array<{ id: TransitionKind; label: string }> = [
  { id: "none", label: "None" },
  { id: "fade", label: "Fade" },
  { id: "slide", label: "Slide from left" },
  { id: "slide-right", label: "Slide from right" },
  { id: "slide-up", label: "Slide from bottom" },
  { id: "slide-down", label: "Slide from top" },
  { id: "zoom", label: "Zoom in" },
  { id: "zoom-out", label: "Zoom out" },
  { id: "wipe", label: "Wipe" },
  { id: "blur", label: "Blur" },
  { id: "spin", label: "Spin" },
  { id: "flip", label: "Flip" },
];

export const MOTION_OPTIONS: Array<{ id: ClipMotion; label: string }> = [
  { id: "none", label: "None" },
  { id: "zoom-in", label: "Slow zoom in (Ken Burns)" },
  { id: "zoom-out", label: "Slow zoom out" },
  { id: "pan-left", label: "Pan left" },
  { id: "pan-right", label: "Pan right" },
  { id: "pulse", label: "Pulse" },
  { id: "shake", label: "Shake" },
  { id: "float", label: "Float" },
];

export const TEXT_ANIMATION_OPTIONS: Array<{ id: TextAnimation; label: string }> = [
  { id: "none", label: "None" },
  { id: "fade", label: "Fade" },
  { id: "slide", label: "Slide" },
  { id: "typewriter", label: "Typewriter" },
  { id: "pop", label: "Pop" },
  { id: "bounce", label: "Bounce" },
  { id: "zoom", label: "Zoom" },
  { id: "blur", label: "Blur in" },
  { id: "rise", label: "Rise" },
];

export const TEXT_EFFECT_OPTIONS: Array<{ id: TextEffect; label: string }> = [
  { id: "none", label: "None" },
  { id: "shadow", label: "Shadow" },
  { id: "glow", label: "Glow" },
  { id: "outline", label: "Outline" },
];

export interface EffectState {
  opacity: number;
  tx: number;
  ty: number;
  scale: number;
  rotate: number;
  rotateY: number;
  blur: number;
  /** Fraction (0..1) of the clip box revealed from the left. 1 = fully shown. */
  reveal: number;
}

export function identityEffect(): EffectState {
  return {
    opacity: 1,
    tx: 0,
    ty: 0,
    scale: 1,
    rotate: 0,
    rotateY: 0,
    blur: 0,
    reveal: 1,
  };
}

/**
 * Transition state for a clip edge. `p` is how "shown" the clip is:
 * 0 = fully hidden (start of IN / end of OUT), 1 = fully shown.
 * Fade is handled by the clip visual itself, so it is identity here.
 */
export function transitionEffect(
  kind: TransitionKind | undefined,
  p: number,
  size: { width: number; height: number }
): EffectState {
  const e = identityEffect();
  const raw = Math.min(1, Math.max(0, p));
  // Smooth cubic ease-out so transitions decelerate naturally instead of snapping linearly
  const q = 1 - Math.pow(1 - raw, 3);
  const inv = 1 - q;
  switch (kind) {
    case "slide":
      e.tx = -inv * size.width * 0.25;
      e.opacity = q;
      break;
    case "slide-right":
      e.tx = inv * size.width * 0.25;
      e.opacity = q;
      break;
    case "slide-up":
      e.ty = inv * size.height * 0.2;
      e.opacity = q;
      break;
    case "slide-down":
      e.ty = -inv * size.height * 0.2;
      e.opacity = q;
      break;
    case "zoom":
      e.scale = 0.6 + 0.4 * q;
      e.opacity = q;
      break;
    case "zoom-out":
      e.scale = 1.4 - 0.4 * q;
      e.opacity = q;
      break;
    case "wipe":
      e.reveal = q;
      break;
    case "blur":
      e.blur = inv * 20;
      e.opacity = q;
      break;
    case "spin":
      e.rotate = -inv * 180;
      e.scale = 0.5 + 0.5 * q;
      e.opacity = q;
      break;
    case "flip":
      e.rotateY = inv * 90;
      e.opacity = q;
      break;
    default:
      break;
  }
  // Normalise -0 to 0.
  e.tx += 0;
  e.ty += 0;
  e.rotate += 0;
  e.rotateY += 0;
  return e;
}

/** Continuous motion applied across the whole duration of a clip. */
export function motionEffect(
  motion: ClipMotion | undefined,
  localSec: number,
  durationSec: number,
  size: { width: number; height: number }
): EffectState {
  const e = identityEffect();
  const t = durationSec > 0 ? Math.min(1, Math.max(0, localSec / durationSec)) : 0;
  switch (motion) {
    case "zoom-in":
      e.scale = 1 + 0.2 * t;
      break;
    case "zoom-out":
      e.scale = 1.2 - 0.2 * t;
      break;
    case "pan-left":
      e.scale = 1.12;
      e.tx = -size.width * 0.05 * t;
      break;
    case "pan-right":
      e.scale = 1.12;
      e.tx = size.width * 0.05 * t;
      break;
    case "pulse":
      e.scale = 1 + 0.04 * Math.sin(localSec * Math.PI * 3);
      break;
    case "shake":
      e.tx = Math.sin(localSec * 45) * 6;
      e.ty = Math.cos(localSec * 52) * 6;
      break;
    case "float":
      e.ty = Math.sin(localSec * 2.2) * 14;
      break;
    default:
      break;
  }
  return e;
}

/** Entrance animation for text / badge clips (first ~0.6s). */
export function textAnimationEffect(
  anim: TextAnimation | undefined,
  localSec: number
): EffectState {
  const e = identityEffect();
  const dur = 0.6;
  const t = Math.min(1, Math.max(0, localSec / dur));
  const ease = 1 - Math.pow(1 - t, 3);
  switch (anim) {
    case "fade":
      e.opacity = t;
      break;
    case "slide":
      e.tx = -40 * (1 - ease);
      e.opacity = ease;
      break;
    case "pop": {
      const s = t < 0.6 ? 0.6 + (1.1 - 0.6) * (t / 0.6) : 1.1 - 0.1 * ((t - 0.6) / 0.4);
      e.scale = s;
      e.opacity = Math.min(1, t * 3);
      break;
    }
    case "bounce":
      e.ty = -Math.abs(Math.sin(t * Math.PI * 2.5)) * 40 * (1 - t);
      e.opacity = Math.min(1, t * 4);
      break;
    case "zoom":
      e.scale = 0.4 + 0.6 * ease;
      e.opacity = ease;
      break;
    case "blur":
      e.blur = 16 * (1 - ease);
      e.opacity = ease;
      break;
    case "rise":
      e.ty = 50 * (1 - ease);
      e.opacity = ease;
      break;
    default:
      break;
  }
  return e;
}

export function clipFilterCss(clip: TimelineClip): string {
  const parts: string[] = [];
  const preset = FILTER_PRESETS.find((p) => p.id === clip.filterPreset);
  if (preset?.css) parts.push(preset.css);
  if (typeof clip.brightness === "number" && clip.brightness !== 1) {
    parts.push(`brightness(${clip.brightness})`);
  }
  if (typeof clip.contrast === "number" && clip.contrast !== 1) {
    parts.push(`contrast(${clip.contrast})`);
  }
  if (typeof clip.saturation === "number" && clip.saturation !== 1) {
    parts.push(`saturate(${clip.saturation})`);
  }
  const temp = clip.temperature ?? 0;
  if (temp > 0) {
    parts.push(`sepia(${(temp * 0.35).toFixed(3)}) hue-rotate(${(-temp * 10).toFixed(1)}deg)`);
  } else if (temp < 0) {
    parts.push(`hue-rotate(${(-temp * 20).toFixed(1)}deg) saturate(${(1 + -temp * 0.1).toFixed(3)})`);
  }
  const hueDeg = (clip.hue ?? 0) + (clip.tint ?? 0) * 25;
  if (hueDeg !== 0) parts.push(`hue-rotate(${hueDeg.toFixed(1)}deg)`);
  if (clip.sharpen && clip.sharpen > 0) parts.push(`url(#sh-${clip.id})`);
  if (clip.effectBlur && clip.effectBlur > 0) {
    parts.push(`blur(${clip.effectBlur}px)`);
  }
  return parts.join(" ");
}

/** 3x3 sharpen convolution kernel for an SVG feConvolveMatrix. */
export function sharpenKernel(amount: number): string {
  const s = Math.min(1, Math.max(0, amount)) * 1.2;
  return `0 ${-s} 0 ${-s} ${1 + 4 * s} ${-s} 0 ${-s} 0`;
}

function regularPolygon(points: Array<[number, number]>): string {
  return `polygon(${points.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(", ")})`;
}

function starPoints(): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 50 : 20;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    pts.push([50 + r * Math.cos(a), 50 + r * Math.sin(a)]);
  }
  return pts;
}

function heartPoints(): Array<[number, number]> {
  const raw: Array<[number, number]> = [];
  for (let i = 0; i < 48; i++) {
    const t = (Math.PI * 2 * i) / 48;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y =
      -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
    raw.push([x, y]);
  }
  const xs = raw.map((p) => p[0]);
  const ys = raw.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return raw.map(([x, y]) => [
    ((x - minX) / (maxX - minX)) * 100,
    ((y - minY) / (maxY - minY)) * 100,
  ]);
}

const SHAPE_CLIP_PATHS: Record<string, string | undefined> = {
  circle: "ellipse(50% 50% at 50% 50%)",
  ellipse: "ellipse(50% 38% at 50% 50%)",
  rounded: "inset(0 round 12%)",
  diamond: "polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)",
  triangle: "polygon(50% 0%, 100% 100%, 0% 100%)",
  arrow:
    "polygon(0% 35%, 60% 35%, 60% 10%, 100% 50%, 60% 90%, 60% 65%, 0% 65%)",
  star: regularPolygon(starPoints()),
  heart: regularPolygon(heartPoints()),
};

/** CSS clip-path for a mask / shape name. `none`, `rect` and `line` return undefined. */
export function shapeClipPath(name?: string): string | undefined {
  if (!name) return undefined;
  return SHAPE_CLIP_PATHS[name];
}

export const MASK_OPTIONS: Array<{ id: string; label: string }> = [
  { id: "none", label: "None" },
  { id: "circle", label: "Circle" },
  { id: "ellipse", label: "Oval" },
  { id: "rounded", label: "Rounded" },
  { id: "star", label: "Star" },
  { id: "heart", label: "Heart" },
  { id: "diamond", label: "Diamond" },
  { id: "triangle", label: "Triangle" },
];

export const BLEND_OPTIONS = [
  "normal",
  "multiply",
  "screen",
  "overlay",
  "darken",
  "lighten",
  "color-dodge",
  "difference",
  "soft-light",
] as const;

export const LIVE_EFFECT_OPTIONS: Array<{ id: LiveEffect; label: string }> = [
  { id: "none", label: "None" },
  { id: "glitch", label: "Glitch" },
  { id: "vhs", label: "VHS" },
  { id: "flash", label: "Flash" },
  { id: "strobe", label: "Strobe" },
  { id: "rgb", label: "RGB split" },
  { id: "scanlines", label: "Scanlines" },
];

/** Deterministic pseudo-random in [0,1) from an integer seed. */
export function seededRandom(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export interface LiveEffectState {
  filter: string;
  tx: number;
  ty: number;
  opacityMul: number;
  scanlines: boolean;
}

/** Frame-based "live" effects (glitch, VHS, flash, strobe ...). */
export function liveEffectState(
  effect: LiveEffect | undefined,
  localSec: number,
  frame: number
): LiveEffectState {
  const out: LiveEffectState = {
    filter: "",
    tx: 0,
    ty: 0,
    opacityMul: 1,
    scanlines: false,
  };
  switch (effect) {
    case "glitch": {
      const r = seededRandom(Math.floor(frame / 3));
      if (r > 0.7) {
        out.tx = (r - 0.85) * 80;
        out.ty = (seededRandom(frame) - 0.5) * 12;
        out.filter = `hue-rotate(${Math.round(r * 90)}deg) drop-shadow(6px 0 rgba(255,0,0,0.7)) drop-shadow(-6px 0 rgba(0,255,255,0.7))`;
      }
      break;
    }
    case "vhs":
      out.filter = "saturate(1.4) contrast(1.1) blur(0.6px)";
      out.tx = (seededRandom(Math.floor(frame / 2)) - 0.5) * 6;
      out.scanlines = true;
      break;
    case "flash": {
      const phase = localSec % 1;
      const pulse = Math.max(0, 1 - phase / 0.18);
      out.filter = `brightness(${(1 + 1.4 * pulse).toFixed(3)})`;
      break;
    }
    case "strobe":
      out.opacityMul = Math.floor(localSec * 8) % 2 === 0 ? 1 : 0.15;
      break;
    case "rgb":
      out.filter =
        "drop-shadow(5px 0 rgba(255,0,60,0.6)) drop-shadow(-5px 0 rgba(0,200,255,0.6))";
      break;
    case "scanlines":
      out.scanlines = true;
      break;
    default:
      break;
  }
  return out;
}

/** New duration of a clip after a speed change (keeps the same source range). */
export function durationAfterSpeedChange(
  durationSec: number,
  oldSpeed: number,
  newSpeed: number
): number {
  const next = (durationSec * oldSpeed) / Math.max(0.01, newSpeed);
  return Math.min(600, Math.max(0.2, Number(next.toFixed(2))));
}

/** Static box styling for image / video / shape clips (crop, mask, corners, border, shadow). */
export function mediaBoxStyle(clip: TimelineClip): {
  clipPath?: string;
  borderRadius?: number;
  border?: string;
  boxShadow?: string;
} {
  const out: ReturnType<typeof mediaBoxStyle> = {};
  const top = clip.cropTop ?? 0;
  const right = clip.cropRight ?? 0;
  const bottom = clip.cropBottom ?? 0;
  const left = clip.cropLeft ?? 0;
  const mask = shapeClipPath(clip.maskShape);
  if (mask) {
    out.clipPath = mask;
  } else if (top || right || bottom || left) {
    out.clipPath = `inset(${top}% ${right}% ${bottom}% ${left}%)`;
  }
  if (clip.cornerRadius) out.borderRadius = clip.cornerRadius;
  if (clip.borderWidth && clip.borderWidth > 0) {
    out.border = `${clip.borderWidth}px solid ${clip.borderColor || "#FFFFFF"}`;
  }
  if (clip.dropShadow && clip.dropShadow > 0 && !out.clipPath) {
    out.boxShadow = `0 ${Math.round(12 * clip.dropShadow)}px ${Math.round(40 * clip.dropShadow)}px rgba(0,0,0,${(0.7 * clip.dropShadow).toFixed(2)})`;
  }
  return out;
}

export function textEffectStyle(
  effect: TextEffect | undefined,
  color: string
): { textShadow?: string; WebkitTextStroke?: string; paintOrder?: string } {
  switch (effect) {
    case "shadow":
      return { textShadow: "0 4px 10px rgba(0,0,0,0.65)" };
    case "glow":
      return { textShadow: `0 0 10px ${color}, 0 0 26px ${color}` };
    case "outline":
      return { WebkitTextStroke: "2px #000000", paintOrder: "stroke fill" };
    default:
      return {};
  }
}

/**
 * 4x5 colour matrix that turns the key colour transparent.
 * Pixels close to the key colour get alpha ~0, neutral colours stay opaque.
 */
export function chromaKeyMatrix(
  key: "green" | "blue",
  strength: number
): string {
  const gain = 2 + strength * 4;
  if (key === "green") {
    return `1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  ${gain * 0.5} ${-gain} ${gain * 0.5} 0 1`;
  }
  return `1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  ${gain * 0.5} ${gain * 0.5} ${-gain} 0 1`;
}

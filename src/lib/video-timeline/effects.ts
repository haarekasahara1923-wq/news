import type {
  ClipMotion,
  FilterPreset,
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
  const q = Math.min(1, Math.max(0, p));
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
  if (clip.effectBlur && clip.effectBlur > 0) {
    parts.push(`blur(${clip.effectBlur}px)`);
  }
  return parts.join(" ");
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

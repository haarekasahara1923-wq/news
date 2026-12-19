import { z } from "zod";

export const videoRatioSchema = z.enum(["9:16", "16:9", "1:1"]);
export type VideoRatio = z.infer<typeof videoRatioSchema>;

export const trackTypeSchema = z.enum([
  "video",
  "overlay",
  "text",
  "subtitles",
  "audio-voice",
  "audio-music",
  "blur",
]);
export type TrackType = z.infer<typeof trackTypeSchema>;

export const clipKindSchema = z.enum([
  "video",
  "image",
  "text",
  "badge",
  "shape",
  "subtitle",
  "audio",
  "blur",
]);
export type ClipKind = z.infer<typeof clipKindSchema>;

export const transitionKindSchema = z.enum([
  "none",
  "fade",
  "slide",
  "slide-right",
  "slide-up",
  "slide-down",
  "zoom",
  "zoom-out",
  "wipe",
  "blur",
  "spin",
  "flip",
]);
export type TransitionKind = z.infer<typeof transitionKindSchema>;

export const textAnimationSchema = z.enum([
  "none",
  "fade",
  "slide",
  "typewriter",
  "pop",
  "bounce",
  "zoom",
  "blur",
  "rise",
]);
export type TextAnimation = z.infer<typeof textAnimationSchema>;

export const filterPresetSchema = z.enum([
  "none",
  "vivid",
  "warm",
  "cool",
  "vintage",
  "bw",
  "sepia",
  "dramatic",
  "fade",
  "cinematic",
  "noir",
  "pastel",
  "neon",
  "golden",
  "moody",
  "retro",
  "sunset",
]);
export type FilterPreset = z.infer<typeof filterPresetSchema>;

export const clipMotionSchema = z.enum([
  "none",
  "zoom-in",
  "zoom-out",
  "pan-left",
  "pan-right",
  "pulse",
  "shake",
  "float",
]);
export type ClipMotion = z.infer<typeof clipMotionSchema>;

export const textEffectSchema = z.enum(["none", "shadow", "glow", "outline"]);
export type TextEffect = z.infer<typeof textEffectSchema>;

export const chromaKeySchema = z.enum(["none", "auto", "green", "blue"]);
export type ChromaKey = z.infer<typeof chromaKeySchema>;

export const maskShapeSchema = z.enum([
  "none",
  "circle",
  "ellipse",
  "rounded",
  "star",
  "heart",
  "diamond",
  "triangle",
]);
export type MaskShape = z.infer<typeof maskShapeSchema>;

export const shapeTypeSchema = z.enum([
  "rect",
  "circle",
  "triangle",
  "star",
  "heart",
  "diamond",
  "arrow",
  "line",
]);
export type ShapeType = z.infer<typeof shapeTypeSchema>;

export const blendModeSchema = z.enum([
  "normal",
  "multiply",
  "screen",
  "overlay",
  "darken",
  "lighten",
  "color-dodge",
  "difference",
  "soft-light",
]);
export type BlendMode = z.infer<typeof blendModeSchema>;

export const liveEffectSchema = z.enum([
  "none",
  "glitch",
  "vhs",
  "flash",
  "strobe",
  "rgb",
  "scanlines",
]);
export type LiveEffect = z.infer<typeof liveEffectSchema>;

export const keyframeSchema = z.object({
  timeSec: z.number().min(0),
  x: z.number().optional(),
  y: z.number().optional(),
  scale: z.number().min(0.1).max(5).optional(),
  opacity: z.number().min(0).max(1).optional(),
});
export type ClipKeyframe = z.infer<typeof keyframeSchema>;

export const clipTransformSchema = z.object({
  x: z.number().default(0),
  y: z.number().default(0),
  width: z.number().min(10).default(1080),
  height: z.number().min(10).default(1920),
  scale: z.number().min(0.1).max(5).default(1),
  rotation: z.number().default(0),
  opacity: z.number().min(0).max(1).default(1),
});

export const timelineTrackSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  type: trackTypeSchema,
  locked: z.boolean().default(false),
  hidden: z.boolean().default(false),
  muted: z.boolean().default(false),
  collapsed: z.boolean().default(false),
});
export type TimelineTrack = z.infer<typeof timelineTrackSchema>;

export const timelineClipSchema = z.object({
  id: z.string().min(1),
  trackId: z.string().min(1),
  kind: clipKindSchema,
  name: z.string().default("Clip"),
  startSec: z.number().min(0),
  durationSec: z.number().min(0.2).max(600),

  // Media source
  sourceUrl: z.string().default(""),
  proxyUrl: z.string().default(""),
  cloudinaryPublicId: z.string().default(""),
  trimInSec: z.number().min(0).default(0),
  trimOutSec: z.number().min(0).default(0),
  speed: z.number().min(0.25).max(4).default(1),
  volume: z.number().min(0).max(1.5).default(1),
  fadeInSec: z.number().min(0).max(5).default(0),
  fadeOutSec: z.number().min(0).max(5).default(0),
  autoDucking: z.boolean().default(false),

  // Visual framing & transform
  fitMode: z.enum(["fit", "fill"]).default("fill"),
  focalPoint: z
    .object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) })
    .default({ x: 0.5, y: 0.5 }),
  transform: clipTransformSchema.default({
    x: 0,
    y: 0,
    width: 1080,
    height: 1920,
    scale: 1,
    rotation: 0,
    opacity: 1,
  }),
  keyframes: z.array(keyframeSchema).default([]),
  transitionIn: transitionKindSchema.default("fade"),
  transitionOut: transitionKindSchema.default("none"),

  // Text / Badge / Subtitle / Blur specifics
  text: z.string().default(""),
  fontFamily: z.string().default("Noto Sans Devanagari"),
  fontSize: z.number().min(12).max(200).default(42),
  fontWeight: z.enum(["400", "600", "700", "800"]).optional(),
  fontStyle: z.enum(["normal", "italic"]).optional(),
  textDecoration: z.enum(["", "underline"]).optional(),
  textEffect: textEffectSchema.optional(),

  // Effects, motion & background removal (all optional for old projects)
  transitionDurSec: z.number().min(0.1).max(2).optional(),
  filterPreset: filterPresetSchema.optional(),
  brightness: z.number().min(0.2).max(2).optional(),
  contrast: z.number().min(0.2).max(2).optional(),
  saturation: z.number().min(0).max(3).optional(),
  effectBlur: z.number().min(0).max(20).optional(),
  motion: clipMotionSchema.optional(),
  chromaKey: chromaKeySchema.optional(),
  chromaStrength: z.number().min(0).max(1).optional(),
  originalSourceUrl: z.string().optional(),

  // VN-style transform / adjust / mask / effects (all optional)
  flipH: z.boolean().optional(),
  flipV: z.boolean().optional(),
  cropTop: z.number().min(0).max(90).optional(),
  cropRight: z.number().min(0).max(90).optional(),
  cropBottom: z.number().min(0).max(90).optional(),
  cropLeft: z.number().min(0).max(90).optional(),
  maskShape: maskShapeSchema.optional(),
  cornerRadius: z.number().min(0).max(400).optional(),
  borderWidth: z.number().min(0).max(40).optional(),
  borderColor: z.string().optional(),
  dropShadow: z.number().min(0).max(1).optional(),
  blendMode: blendModeSchema.optional(),
  temperature: z.number().min(-1).max(1).optional(),
  tint: z.number().min(-1).max(1).optional(),
  hue: z.number().min(-180).max(180).optional(),
  sharpen: z.number().min(0).max(1).optional(),
  vignette: z.number().min(0).max(1).optional(),
  grain: z.number().min(0).max(1).optional(),
  liveEffect: liveEffectSchema.optional(),
  blurFill: z.boolean().optional(),
  freeze: z.boolean().optional(),
  shapeType: shapeTypeSchema.optional(),
  fill: z.string().default("#FFFFFF"),
  bgColor: z.string().default(""),
  align: z.enum(["left", "center", "right"]).default("left"),
  textAnimation: textAnimationSchema.default("fade"),
  mediaLabel: z.enum(["none", "file_photo", "symbolic"]).default("none"),
  blurRadius: z.number().min(4).max(40).default(18),
  locked: z.boolean().default(false),
  hidden: z.boolean().default(false),
});
export type TimelineClip = z.infer<typeof timelineClipSchema>;

export const goonjVideoProjectSchema = z.object({
  meta: z.object({
    version: z.literal(1).default(1),
    title: z.string().default("Untitled Video"),
    ratio: videoRatioSchema.default("9:16"),
    fps: z.literal(30).default(30),
    durationSec: z.number().min(1).max(600).default(15),
    background: z.string().default("#090D16"),
    backgroundImage: z.string().optional(),
    brandSnapshotId: z.string().nullable().optional(),
    newsId: z.string().nullable().optional(),
    templateId: z.string().default("V1"),
    burnInSubtitles: z.boolean().default(true),
    tickerText: z
      .string()
      .default("ताज़ा और विश्वसनीय खबरों के लिए गूंज न्यूज़ से जुड़ें"),
    location: z.string().default("जयपुर"),
    reporter: z.string().default("गूंज डेस्क"),
    accentColor: z.string().default("#DC2626"),
    channelName: z.string().default("Goonj"),
    logoUrl: z.string().default(""),
  }),
  tracks: z.array(timelineTrackSchema).min(1),
  clips: z.array(timelineClipSchema),
  markers: z.array(z.object({ id: z.string(), timeSec: z.number(), label: z.string() })).default([]),
});
export type GoonjVideoProject = z.infer<typeof goonjVideoProjectSchema>;

export function getVideoDimensions(ratio: VideoRatio): {
  width: number;
  height: number;
} {
  switch (ratio) {
    case "16:9":
      return { width: 1920, height: 1080 };
    case "1:1":
      return { width: 1080, height: 1080 };
    case "9:16":
    default:
      return { width: 1080, height: 1920 };
  }
}

import { z } from "zod";

export const designRatioSchema = z.enum(["1:1", "4:5", "9:16", "16:9", "custom"]);
export type DesignRatio = z.infer<typeof designRatioSchema>;

export const designTypeSchema = z.enum(["flyer", "thumbnail"]);
export type DesignType = z.infer<typeof designTypeSchema>;

export function getDesignDimensions(ratio: DesignRatio): {
  width: number;
  height: number;
} {
  switch (ratio) {
    case "4:5":
      return { width: 1080, height: 1350 };
    case "9:16":
      return { width: 1080, height: 1920 };
    case "16:9":
      return { width: 1280, height: 720 };
    case "1:1":
    default:
      return { width: 1080, height: 1080 };
  }
}

const baseLayerSchema = z.object({
  id: z.string().min(1),
  name: z.string().default("Layer"),
  x: z.number(),
  y: z.number(),
  width: z.number().min(10),
  height: z.number().min(10),
  rotation: z.number().default(0),
  opacity: z.number().min(0).max(1).default(1),
  visible: z.boolean().default(true),
  locked: z.boolean().default(false),
  groupId: z.string().optional(),
});

export const textLayerSchema = baseLayerSchema.extend({
  type: z.literal("text"),
  text: z.string(),
  fontFamily: z.string().default("Noto Sans Devanagari"),
  fontSize: z.number().min(10).max(240).default(44),
  fontWeight: z.enum(["400", "500", "600", "700", "800"]).default("700"),
  fontStyle: z.enum(["normal", "italic"]).optional(),
  textDecoration: z.enum(["", "underline"]).optional(),
  fill: z.string().default("#FFFFFF"),
  align: z.enum(["left", "center", "right"]).default("left"),
  lineHeight: z.number().min(1.1).max(2.2).default(1.4),
  letterSpacing: z.number().default(0),
  shadowColor: z.string().optional(),
  shadowBlur: z.number().optional(),
  stroke: z.string().optional(),
  strokeWidth: z.number().optional(),
  backgroundColor: z.string().optional(),
  padding: z.number().default(8),
  autoFit: z.boolean().default(true),
  minFontSize: z.number().default(20),
});

export const imageLayerSchema = baseLayerSchema.extend({
  type: z.literal("image"),
  src: z.string().min(1),
  fitMode: z.enum(["fit", "fill"]).default("fill"),
  focalPoint: z
    .object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) })
    .default({ x: 0.5, y: 0.5 }),
  flipX: z.boolean().default(false),
  flipY: z.boolean().default(false),
  brightness: z.number().min(-1).max(1).default(0),
  contrast: z.number().min(-100).max(100).default(0),
  blurRadius: z.number().min(0).max(40).default(0),
  cornerRadius: z.number().min(0).max(500).default(12),
  stroke: z.string().optional(),
  strokeWidth: z.number().min(0).max(40).optional(),
  crop: z
    .object({
      xPct: z.number().min(0).max(0.9).default(0),
      yPct: z.number().min(0).max(0.9).default(0),
      wPct: z.number().min(0.1).max(1).default(1),
      hPct: z.number().min(0.1).max(1).default(1),
    })
    .optional(),
});

export const shapeLayerSchema = baseLayerSchema.extend({
  type: z.literal("shape"),
  shapeKind: z
    .enum([
      "rect",
      "circle",
      "line",
      "arrow",
      "triangle",
      "star",
      "pill",
      "diamond",
      "hexagon",
    ])
    .default("rect"),
  fill: z.string().default("#1D4ED8"),
  stroke: z.string().optional(),
  strokeWidth: z.number().default(0),
  cornerRadius: z.number().default(0),
  fillImageUrl: z.string().optional(),
  fillImageScale: z.number().min(0.5).max(3).optional(),
  fillImageOffsetX: z.number().min(-500).max(500).optional(),
  fillImageOffsetY: z.number().min(-500).max(500).optional(),
});

export const badgeLayerSchema = baseLayerSchema.extend({
  type: z.literal("badge"),
  text: z.string().default("ब्रेकिंग न्यूज़"),
  fill: z.string().default("#DC2626"),
  textColor: z.string().default("#FFFFFF"),
  fontSize: z.number().default(24),
  cornerRadius: z.number().default(8),
  stroke: z.string().optional(),
  strokeWidth: z.number().min(0).max(20).optional(),
});

export const qrLayerSchema = baseLayerSchema.extend({
  type: z.literal("qr"),
  url: z.string().default("https://goonjnews.in"),
  fgColor: z.string().default("#0F172A"),
  bgColor: z.string().default("#FFFFFF"),
});

export const designLayerSchema = z.discriminatedUnion("type", [
  textLayerSchema,
  imageLayerSchema,
  shapeLayerSchema,
  badgeLayerSchema,
  qrLayerSchema,
]);

export type DesignLayer = z.infer<typeof designLayerSchema>;
export type TextLayer = z.infer<typeof textLayerSchema>;
export type ImageLayer = z.infer<typeof imageLayerSchema>;
export type ShapeLayer = z.infer<typeof shapeLayerSchema>;
export type BadgeLayer = z.infer<typeof badgeLayerSchema>;
export type QrLayer = z.infer<typeof qrLayerSchema>;

export const goonjDesignSchema = z.object({
  version: z.literal(1).default(1),
  type: designTypeSchema.default("flyer"),
  ratio: designRatioSchema.default("1:1"),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  background: z.object({
    type: z.enum(["solid", "gradient", "image"]).default("gradient"),
    color: z.string().default("#0F172A"),
    gradientStart: z.string().default("#0F172A"),
    gradientEnd: z.string().default("#1E3A8A"),
    imageUrl: z.string().optional(),
    imageOpacity: z.number().min(0.1).max(1).optional(),
  }),
  layers: z.array(designLayerSchema),
});

export type GoonjDesign = z.infer<typeof goonjDesignSchema>;

export interface DesignEngine {
  id: "konva" | "polotno";
  label: string;
  exportImage: (options: {
    format: "png" | "jpg";
    pixelRatio: number;
    quality?: number;
  }) => Promise<string>;
}

export function createStarterDesign(options: {
  type?: DesignType;
  ratio?: DesignRatio;
  headline?: string;
  location?: string;
  reporter?: string;
  imageUrl?: string;
  primaryColor?: string;
  accentColor?: string;
}): GoonjDesign {
  const ratio = options.ratio ?? (options.type === "thumbnail" ? "16:9" : "1:1");
  const { width, height } = getDesignDimensions(ratio);
  const primary = options.primaryColor ?? "#1D4ED8";
  const accent = options.accentColor ?? "#F97316";

  const layers: DesignLayer[] = [
    {
      id: "badge-1",
      name: "Breaking Badge",
      type: "badge",
      x: 48,
      y: 44,
      width: 280,
      height: 54,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      text: "ब्रेकिंग न्यूज़ • BREAKING",
      fill: "#DC2626",
      textColor: "#FFFFFF",
      fontSize: 22,
      cornerRadius: 8,
    },
    {
      id: "brand-chip",
      name: "Channel Name",
      type: "text",
      x: width - 260,
      y: 44,
      width: 212,
      height: 54,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      text: "GOONJ NEWS",
      fontFamily: "Noto Sans Devanagari",
      fontSize: 28,
      fontWeight: "800",
      fill: accent,
      align: "right",
      lineHeight: 1.3,
      letterSpacing: 0.5,
      padding: 4,
      autoFit: true,
      minFontSize: 18,
    },
  ];

  if (options.imageUrl) {
    layers.push({
      id: "photo-1",
      name: "Main Photo",
      type: "image",
      x: 48,
      y: 120,
      width: width - 96,
      height: Math.round(height * 0.45),
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      src: options.imageUrl,
      fitMode: "fill",
      focalPoint: { x: 0.5, y: 0.5 },
      flipX: false,
      flipY: false,
      brightness: 0,
      contrast: 0,
      blurRadius: 0,
      cornerRadius: 16,
    });
  } else {
    layers.push({
      id: "photo-placeholder",
      name: "Photo Frame",
      type: "shape",
      shapeKind: "rect",
      x: 48,
      y: 120,
      width: width - 96,
      height: Math.round(height * 0.45),
      rotation: 0,
      opacity: 0.9,
      visible: true,
      locked: false,
      fill: "#1E293B",
      stroke: primary,
      strokeWidth: 3,
      cornerRadius: 16,
    });
  }

  layers.push({
    id: "headline-1",
    name: "Headline",
    type: "text",
    x: 48,
    y: 140 + Math.round(height * 0.45),
    width: width - 96,
    height: Math.round(height * 0.24),
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    text:
      options.headline ||
      "जयपुर में भारी बारिश के बाद प्रशासन अलर्ट, प्रमुख मार्गों पर यातायात प्रभावित",
    fontFamily: "Noto Sans Devanagari",
    fontSize: ratio === "16:9" ? 54 : 46,
    fontWeight: "800",
    fill: "#FFFFFF",
    align: "left",
    lineHeight: 1.4,
    letterSpacing: 0,
    padding: 8,
    autoFit: true,
    minFontSize: 22,
  });

  layers.push({
    id: "meta-1",
    name: "Location & Reporter",
    type: "text",
    x: 48,
    y: height - 86,
    width: width - 96,
    height: 44,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    text: `📍 ${options.location || "जयपुर"}  •  रिपोर्ट: ${options.reporter || "गूंज डेस्क"}`,
    fontFamily: "Noto Sans Devanagari",
    fontSize: 22,
    fontWeight: "600",
    fill: "#CBD5E1",
    align: "left",
    lineHeight: 1.35,
    letterSpacing: 0,
    padding: 4,
    autoFit: true,
    minFontSize: 16,
  });

  return {
    version: 1,
    type: options.type ?? "flyer",
    ratio,
    width,
    height,
    background: {
      type: "gradient",
      color: "#0F172A",
      gradientStart: "#0F172A",
      gradientEnd: primary,
    },
    layers,
  };
}

export function bindDesignPlaceholders(
  design: GoonjDesign,
  bindings: Record<string, string | undefined>
): GoonjDesign {
  const replaceTokens = (val: string) =>
    val.replace(/\{\{(\w+)\}\}/g, (_, key: string) => bindings[key] ?? "");

  return {
    ...design,
    layers: design.layers.map((layer) => {
      if (layer.type === "text" || layer.type === "badge") {
        return { ...layer, text: replaceTokens(layer.text) };
      }
      if (layer.type === "image") {
        const replaced = replaceTokens(layer.src);
        return { ...layer, src: replaced || layer.src };
      }
      return layer;
    }),
  };
}

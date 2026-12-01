import { z } from "zod";

export const templateConfigSchema = z.object({
  baseCode: z.string().min(2).max(16),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#1D4ED8"),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#F97316"),
  fontFamily: z.string().default("Noto Sans Devanagari"),
  animationPreset: z.enum(["fade", "slide", "zoom"]).default("fade"),
  showTicker: z.boolean().default(true),
  showLocation: z.boolean().default(true),
  showReporterCredit: z.boolean().default(true),
  showWatermark: z.boolean().default(true),
  safePaddingPx: z.number().int().min(16).max(120).default(36),
});

export type TemplateConfigJson = z.infer<typeof templateConfigSchema>;

export const createTemplateSchema = z.object({
  code: z.string().trim().min(2).max(32),
  name: z.string().trim().min(2).max(120),
  kind: z.enum(["video", "flyer", "thumbnail"]),
  status: z.enum(["draft", "published"]).default("draft"),
  config: templateConfigSchema,
});

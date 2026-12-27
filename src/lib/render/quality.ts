import { z } from "zod";
import { getDimensions, type AspectRatio } from "@/remotion/types";

export const exportQualitySchema = z.enum(["360p", "540p", "720p", "1080p"]);
export type ExportQuality = z.infer<typeof exportQualitySchema>;

export interface ExportQualityPreset {
  id: ExportQuality;
  label: string;
  hint: string;
  shortSide: number;
  scale: number;
  crf: number;
}

export const EXPORT_QUALITY_PRESETS: Record<ExportQuality, ExportQualityPreset> = {
  "360p": {
    id: "360p",
    label: "360p",
    hint: "Fastest render • Small file",
    shortSide: 360,
    scale: 1 / 3,
    crf: 26,
  },
  "540p": {
    id: "540p",
    label: "540p",
    hint: "Balanced speed & size",
    shortSide: 540,
    scale: 0.5,
    crf: 23,
  },
  "720p": {
    id: "720p",
    label: "720p HD",
    hint: "Recommended • Crisp mobile & web",
    shortSide: 720,
    scale: 2 / 3,
    crf: 21,
  },
  "1080p": {
    id: "1080p",
    label: "1080p Full HD",
    hint: "Highest quality • Larger file",
    shortSide: 1080,
    scale: 1,
    crf: 18,
  },
};

export const EXPORT_QUALITY_LIST: ExportQualityPreset[] = [
  EXPORT_QUALITY_PRESETS["360p"],
  EXPORT_QUALITY_PRESETS["540p"],
  EXPORT_QUALITY_PRESETS["720p"],
  EXPORT_QUALITY_PRESETS["1080p"],
];

export function resolveExportQuality(raw: unknown): ExportQualityPreset {
  const parsed = exportQualitySchema.safeParse(raw);
  return EXPORT_QUALITY_PRESETS[parsed.success ? parsed.data : "1080p"];
}

/**
 * Compute even-aligned pixel dimensions for an aspect ratio and export quality.
 */
export function getExportDimensions(
  ratio: AspectRatio,
  quality: ExportQuality
): { width: number; height: number } {
  const base = getDimensions(ratio);
  const preset = EXPORT_QUALITY_PRESETS[quality];
  const even = (n: number) => Math.max(2, Math.round((n * preset.scale) / 2) * 2);
  return {
    width: even(base.width),
    height: even(base.height),
  };
}

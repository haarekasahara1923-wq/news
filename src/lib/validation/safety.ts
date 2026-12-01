import { z } from "zod";

export const safetyFlagSchema = z.object({
  category: z.string(),
  severity: z.enum(["hard_block", "advisory"]),
  explanationHi: z.string(),
  guidelineSlug: z.string(),
});

export const safetyResponseSchema = z.object({
  flags: z.array(safetyFlagSchema).default([]),
});

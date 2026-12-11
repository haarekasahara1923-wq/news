import { z } from "zod";

export const mediaAttachmentSchema = z.object({
  kind: z.enum(["image", "video", "audio", "pdf"]),
  fileName: z.string().min(1).max(255),
  cloudinaryPublicId: z.string().optional().default(""),
  r2Key: z.string().optional().nullable(),
  mimeType: z.string().optional().nullable(),
  originalUrl: z.string().url(),
  playbackUrl: z.string().url().optional().nullable(),
  width: z.number().int().positive().optional().nullable(),
  height: z.number().int().positive().optional().nullable(),
  durationSec: z.number().nonnegative().optional().nullable(),
  bytes: z.number().int().positive().optional().nullable(),
});

export const createSubmissionSchema = z.object({
  id: z.string().uuid().optional(),
  reporterId: z.string().uuid().optional(), // Admin Quick Add only
  intakeSource: z.enum(["portal", "quick_add", "share_target"]).optional(),
  headline: z.string().trim().min(3, "Headline is required").max(240),
  whatFact: z.string().trim().max(2000).optional().default(""),
  whereFact: z.string().trim().max(500).optional().default(""),
  whenFact: z.string().trim().max(300).optional().default(""),
  whoFact: z.string().trim().max(500).optional().default(""),
  details: z.string().trim().max(8000).optional().default(""),
  sourceInfo: z.string().trim().max(500).optional().default(""),
  category: z.string().trim().max(80).optional().default("General"),
  location: z.string().trim().max(140).optional().default(""),
  consentGiven: z.boolean(),
  action: z.enum(["draft", "submit"]),
  media: z.array(mediaAttachmentSchema).max(20).optional().default([]),
});

export const reviewSubmissionSchema = z.object({
  submissionId: z.string().uuid(),
  status: z.enum([
    "under_review",
    "needs_changes",
    "approved",
    "published",
    "rejected",
  ]),
  adminNote: z.string().max(1000).optional(),
  publishedLinks: z
    .object({
      youtube: z.string().url().optional().or(z.literal("")),
      instagram: z.string().url().optional().or(z.literal("")),
      facebook: z.string().url().optional().or(z.literal("")),
    })
    .optional(),
});

export const aiExtractResponseSchema = z.object({
  headline: z.string().default(""),
  whatFact: z.string().default(""),
  whereFact: z.string().default(""),
  whenFact: z.string().default(""),
  whoFact: z.string().default(""),
  details: z.string().default(""),
  category: z.string().default("General"),
  location: z.string().default(""),
});

export type MediaAttachmentInput = z.infer<typeof mediaAttachmentSchema>;
export type CreateSubmissionInput = z.infer<typeof createSubmissionSchema>;
export type AiExtractOutput = z.infer<typeof aiExtractResponseSchema>;

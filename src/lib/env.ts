import { z } from "zod";
import { normalizeIndianMobile } from "./validation/auth";

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  AUTH_SECRET: z.string().min(16, "AUTH_SECRET must be at least 16 characters"),
  AUTH_URL: z.string().trim().url().optional(),
  NEXT_PUBLIC_APP_URL: z.string().trim().url().optional(),

  ADMIN_NAME: z.string().trim().min(2).default("Goonj Admin"),
  ADMIN_MOBILE: z
    .string()
    .trim()
    .transform(normalizeIndianMobile)
    .refine((v) => /^[6-9]\d{9}$/.test(v), "ADMIN_MOBILE must be a valid 10-digit Indian mobile"),
  ADMIN_PASSWORD: z.string().min(8, "ADMIN_PASSWORD must be at least 8 characters"),

  CLOUDINARY_CLOUD_NAME: z.string().optional().default(""),
  CLOUDINARY_API_KEY: z.string().optional().default(""),
  CLOUDINARY_API_SECRET: z.string().optional().default(""),
  CLOUDINARY_FOLDER: z.string().default("goonj"),

  MAX_IMAGE_MB: z.coerce.number().positive().default(10),
  MAX_VIDEO_MB: z.coerce.number().positive().default(2048),
  MAX_VIDEO_SIZE_MB: z.coerce.number().positive().default(500),
  MAX_AUDIO_MB: z.coerce.number().positive().default(50),
  MAX_PDF_MB: z.coerce.number().positive().default(10),

  R2_ACCOUNT_ID: z.string().optional().default(""),
  R2_ACCESS_KEY_ID: z.string().optional().default(""),
  R2_SECRET_ACCESS_KEY: z.string().optional().default(""),
  R2_BUCKET_NAME: z.string().optional().default(""),
  R2_PUBLIC_URL: z.string().optional().default(""),

  UPSTASH_REDIS_REST_URL: z.string().optional().default(""),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional().default(""),

  BLOB_READ_WRITE_TOKEN: z.string().optional().default(""),
  CRON_SECRET: z.string().optional().default(""),

  GEMINI_API_KEY: z.string().optional().default(""),
  GEMINI_MODEL: z.string().default("gemini-3.8-flash"),
  GROQ_API_KEY: z.string().optional().default(""),
  GROQ_TEXT_MODEL: z.string().default("openai/gpt-oss-120b"),
  GROQ_STT_MODEL: z.string().default("whisper-large-v3"),

  FAL_KEY: z.string().optional().default(""),
  FAL_IMAGE_SHARPEN_MODEL: z.string().default("topaz/sharpen/image"),
  FAL_IMAGE_UPSCALE_MODEL: z.string().default("topaz/upscale/image/precision"),
  FAL_VIDEO_UPSCALE_MODEL: z.string().default("topaz/upscale/video/precision"),
  FAL_AUDIO_CLEAN_MODEL: z.string().default("fal-ai/deepfilternet3"),

  AI_MONTHLY_BUDGET_USD: z.coerce.number().positive().default(25),

  NEXT_PUBLIC_ENABLE_POLOTNO_TRIAL: z
    .enum(["true", "false"])
    .optional()
    .default("false"),
  NEXT_PUBLIC_POLOTNO_KEY: z.string().optional().default(""),
  NEXT_PUBLIC_DESIGN_MAX_EXPORT_PIXEL_RATIO: z.coerce
    .number()
    .min(1)
    .max(3)
    .default(2),
  NEXT_PUBLIC_VIDEO_TIMELINE_ENABLED: z
    .enum(["true", "false"])
    .optional()
    .default("true"),
  NEXT_PUBLIC_VIDEO_PROXY_WIDTH: z.coerce
    .number()
    .int()
    .min(360)
    .max(1920)
    .default(720),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedEnv: ServerEnv | null = null;

/**
 * Validates and returns server environment variables.
 * Throws a clear error listing missing/invalid keys when called at runtime.
 */
export function getServerEnv(): ServerEnv {
  if (cachedEnv) return cachedEnv;
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid environment variables:\n${formatted}`);
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}

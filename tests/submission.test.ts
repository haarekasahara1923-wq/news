import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  aiExtractResponseSchema,
  createSubmissionSchema,
} from "@/lib/validation/submission";
import { isAllowedMediaUrl } from "@/lib/cloudinary";

describe("Submission & AI Extract validation", () => {
  it("validates a complete submission payload", () => {
    const parsed = createSubmissionSchema.safeParse({
      headline: "Heavy rain in Jaipur",
      whatFact: "Waterlogging on main roads",
      whereFact: "MI Road, Jaipur",
      consentGiven: true,
      action: "submit",
      media: [],
    });
    expect(parsed.success).toBe(true);
  });

  it("validates AI Extract JSON and fills defaults for missing fields", () => {
    const parsed = aiExtractResponseSchema.safeParse({
      headline: "Bridge opened in Kota",
      whatFact: "New bridge inaugurated",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.whereFact).toBe("");
      expect(parsed.data.whenFact).toBe("");
    }
  });
});

describe("SSRF media URL protection", () => {
  beforeEach(() => {
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "goonj-cloud");
  });

  it("allows only configured Cloudinary HTTPS URLs", () => {
    expect(
      isAllowedMediaUrl("https://res.cloudinary.com/goonj-cloud/image/upload/v1/a.jpg")
    ).toBe(true);
    expect(
      isAllowedMediaUrl("https://res.cloudinary.com/other-cloud/image/upload/v1/a.jpg")
    ).toBe(false);
    expect(isAllowedMediaUrl("http://169.254.169.254/latest/meta-data")).toBe(false);
    expect(isAllowedMediaUrl("https://evil.com/video.mp4")).toBe(false);
  });
});

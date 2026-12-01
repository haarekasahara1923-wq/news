import { describe, expect, it } from "vitest";
import {
  indianMobileSchema,
  normalizeIndianMobile,
  reporterSignupSchema,
  strongPasswordSchema,
} from "@/lib/validation/auth";

describe("Indian mobile validation", () => {
  it("normalizes +91 and leading 0 prefixes", () => {
    expect(normalizeIndianMobile("+91 98765 43210")).toBe("9876543210");
    expect(normalizeIndianMobile("09876543210")).toBe("9876543210");
    expect(normalizeIndianMobile("919876543210")).toBe("9876543210");
  });

  it("accepts valid 10-digit Indian mobile numbers starting with 6-9", () => {
    expect(indianMobileSchema.parse("9876543210")).toBe("9876543210");
    expect(indianMobileSchema.parse("+91-6123456789")).toBe("6123456789");
  });

  it("rejects invalid mobile numbers", () => {
    expect(() => indianMobileSchema.parse("5876543210")).toThrow();
    expect(() => indianMobileSchema.parse("12345")).toThrow();
  });
});

describe("Password & signup validation", () => {
  it("enforces strong password rules", () => {
    expect(strongPasswordSchema.safeParse("weak").success).toBe(false);
    expect(strongPasswordSchema.safeParse("alllowercase1").success).toBe(false);
    expect(strongPasswordSchema.safeParse("Goonj@2026").success).toBe(true);
  });

  it("validates reporter signup payload without allowing role escalation", () => {
    const parsed = reporterSignupSchema.safeParse({
      name: "Ravi Kumar",
      mobile: "+91 9876543210",
      password: "Password1",
      cityArea: "Jaipur",
      address: "123 MI Road, Jaipur",
      email: "",
      role: "admin", // extra field must be stripped
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect("role" in parsed.data).toBe(false);
      expect(parsed.data.mobile).toBe("9876543210");
    }
  });
});

import { describe, expect, it } from "vitest";
import {
  generateOneTimePasscode,
  hashOneTimePasscode,
} from "@/lib/one-time-passcode";

describe("Single-use 8h one-time passcode helpers", () => {
  it("generates an 8-character XXXX-XXXX code using unambiguous chars", () => {
    const code = generateOneTimePasscode();
    expect(code).toMatch(/^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
  });

  it("normalizes hyphens, spaces, and casing when hashing", () => {
    const code = generateOneTimePasscode();
    const compact = code.replace("-", "").toLowerCase();
    expect(hashOneTimePasscode(code)).toBe(hashOneTimePasscode(`  ${compact}  `));
    expect(hashOneTimePasscode(code)).toHaveLength(64);
  });
});

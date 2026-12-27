import crypto from "crypto";

const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/**
 * Generate a human-readable 8-character single-use passcode formatted as XXXX-XXXX.
 */
export function generateOneTimePasscode(): string {
  const bytes = crypto.randomBytes(8);
  let raw = "";
  for (let i = 0; i < 8; i++) {
    raw += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

/**
 * Normalize user input (strip hyphens/spaces, uppercase) and return SHA-256 hex digest.
 */
export function hashOneTimePasscode(input: string): string {
  const normalized = input.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  return crypto.createHash("sha256").update(normalized).digest("hex");
}

export interface DesignSafetyInput {
  hasHardBlock?: boolean | null;
  adminConsent?: boolean | null;
  safetyApproved?: boolean | null;
}

export function canExportDesignForSafety(input: DesignSafetyInput): {
  allowed: boolean;
  reason?: string;
} {
  if (input.hasHardBlock) {
    return {
      allowed: false,
      reason:
        "Export blocked: Safety Check flagged a hard block on this news item. Resolve and approve in the Safety Check panel first.",
    };
  }
  return { allowed: true };
}

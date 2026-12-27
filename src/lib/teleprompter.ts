export const PROMPTER_MIN_SPEED = 0;
export const PROMPTER_MAX_SPEED = 20;
export const PROMPTER_MIN_OPACITY = 0;
export const PROMPTER_MAX_OPACITY = 85;

/**
 * Clamp teleprompter scroll speed strictly to 0-20.
 * Speed 0 means paused/stationary.
 */
export function clampPrompterSpeed(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(PROMPTER_MIN_SPEED, Math.min(PROMPTER_MAX_SPEED, Math.round(value)));
}

/**
 * Clamp teleprompter background opacity percentage to 0-85.
 */
export function clampPrompterOpacity(value: number): number {
  if (!Number.isFinite(value)) return 15;
  return Math.max(
    PROMPTER_MIN_OPACITY,
    Math.min(PROMPTER_MAX_OPACITY, Math.round(value))
  );
}

/**
 * Compute smooth pixel scroll delta for a frame given speed (0-20) and elapsed ms.
 * Speed 0 -> 0 px/s, Speed 1 -> 20 px/s, Speed 20 -> 400 px/s.
 */
export function computeScrollDeltaPx(speed: number, deltaMs: number): number {
  const clamped = clampPrompterSpeed(speed);
  if (clamped <= 0 || !Number.isFinite(deltaMs) || deltaMs <= 0) return 0;
  const clampedDeltaMs = Math.min(deltaMs, 100);
  return (clamped * 20 * clampedDeltaMs) / 1000;
}

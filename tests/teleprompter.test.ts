import { describe, expect, it } from "vitest";
import {
  clampPrompterOpacity,
  clampPrompterSpeed,
  computeScrollDeltaPx,
  PROMPTER_MAX_OPACITY,
  PROMPTER_MAX_SPEED,
  PROMPTER_MIN_OPACITY,
  PROMPTER_MIN_SPEED,
} from "@/lib/teleprompter";

describe("Teleprompter helpers", () => {
  it("clamps speed strictly between 0 and 20 and preserves 0", () => {
    expect(PROMPTER_MIN_SPEED).toBe(0);
    expect(PROMPTER_MAX_SPEED).toBe(20);
    expect(clampPrompterSpeed(0)).toBe(0);
    expect(clampPrompterSpeed(-5)).toBe(0);
    expect(clampPrompterSpeed(1)).toBe(1);
    expect(clampPrompterSpeed(2)).toBe(2);
    expect(clampPrompterSpeed(12)).toBe(12);
    expect(clampPrompterSpeed(20)).toBe(20);
    expect(clampPrompterSpeed(35)).toBe(20);
    expect(clampPrompterSpeed(Number.NaN)).toBe(0);
  });

  it("clamps background opacity between 0 and 85", () => {
    expect(PROMPTER_MIN_OPACITY).toBe(0);
    expect(PROMPTER_MAX_OPACITY).toBe(85);
    expect(clampPrompterOpacity(0)).toBe(0);
    expect(clampPrompterOpacity(-10)).toBe(0);
    expect(clampPrompterOpacity(15)).toBe(15);
    expect(clampPrompterOpacity(85)).toBe(85);
    expect(clampPrompterOpacity(100)).toBe(85);
    expect(clampPrompterOpacity(Number.NaN)).toBe(15);
  });

  it("computes smooth scroll delta in px and returns 0 when speed is 0", () => {
    expect(computeScrollDeltaPx(0, 16)).toBe(0);
    expect(computeScrollDeltaPx(-2, 16)).toBe(0);
    expect(computeScrollDeltaPx(1, 50)).toBeCloseTo(1);
    expect(computeScrollDeltaPx(10, 50)).toBeCloseTo(10);
    expect(computeScrollDeltaPx(20, 50)).toBeCloseTo(20);
    // Caps large frame gaps at 100ms to prevent scroll jumps
    expect(computeScrollDeltaPx(10, 500)).toBeCloseTo(20);
  });
});

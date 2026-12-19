import { describe, expect, it } from "vitest";
import { climbFor, type ClimbPreset } from "@/lib/climb";
import { MAX_CLIMB_M, MAX_KM, MIN_KM } from "@/lib/types";

describe("climbing wish", () => {
  const presets: ClimbPreset[] = ["flat", "hilly", "mountain"];

  it("is never more than the server accepts, on any ride length", () => {
    for (const preset of presets) {
      for (let km = MIN_KM; km <= MAX_KM; km++) {
        const m = climbFor(preset, km);
        expect(m).toBeGreaterThanOrEqual(0);
        expect(m).toBeLessThanOrEqual(MAX_CLIMB_M);
      }
    }
  });

  it("scales with the distance", () => {
    expect(climbFor("flat", 100)).toBe(500);
    expect(climbFor("hilly", 100)).toBe(1200);
    expect(climbFor("mountain", 100)).toBe(2500);
  });

  it("allows Mountain on a 2000 km loop, the case that used to be refused", () => {
    expect(climbFor("mountain", MAX_KM)).toBe(50_000);
    expect(climbFor("mountain", MAX_KM)).toBeLessThanOrEqual(MAX_CLIMB_M);
  });
});

import { MAX_CLIMB_M } from "./types";

export type ClimbPreset = "flat" | "hilly" | "mountain";

// Metres of climbing per kilometre that each choice aims for.
export const CLIMB_PER_KM: Record<ClimbPreset, number> = { flat: 5, hilly: 12, mountain: 25 };

/** The climbing a choice stands for on a ride of this length, in metres, never more than the most that can be asked for. */
export function climbFor(preset: ClimbPreset, km: number): number {
  return Math.min(MAX_CLIMB_M, Math.round((km * CLIMB_PER_KM[preset]) / 10) * 10);
}

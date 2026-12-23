import type { League, Tier } from "../types/pokemon.ts";

/** Last PvPoke Overall rank included in each tier. Anything below C is D. */
export const TIER_CUTOFFS: Record<League, Record<Exclude<Tier, "D">, number>> = {
  great: { S: 25, A: 75, B: 150, C: 300 },
  ultra: { S: 25, A: 75, B: 150, C: 300 },
  master: { S: 10, A: 25, B: 50, C: 100 },
};

/** Last rank among attackers of the same type included in each raid tier. */
export const RAID_CUTOFFS = { S: 3, A: 7, B: 12, C: 20 };
/** Types with many good attackers: this percentage of the best one is also enough for C. */
export const RAID_MIN_SCORE = 75;

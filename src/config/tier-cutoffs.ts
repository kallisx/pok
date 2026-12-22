import type { League, Tier } from "../types/pokemon.ts";

/** Last PvPoke Overall rank included in each tier. Anything below C is D. */
export const TIER_CUTOFFS: Record<League, Record<Exclude<Tier, "D">, number>> = {
  great: { S: 25, A: 75, B: 150, C: 300 },
  ultra: { S: 25, A: 75, B: 150, C: 300 },
  master: { S: 10, A: 25, B: 50, C: 100 },
};

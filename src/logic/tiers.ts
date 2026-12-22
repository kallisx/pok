import { TIER_CUTOFFS } from "../config/tier-cutoffs.ts";
import type { League, Tier } from "../types/pokemon.ts";

export function tierForRank(league: League, rank: number): Tier {
  if (!Number.isInteger(rank) || rank < 1) {
    throw new RangeError(`Invalid rank: ${rank}`);
  }
  const cutoffs = TIER_CUTOFFS[league];
  if (rank <= cutoffs.S) return "S";
  if (rank <= cutoffs.A) return "A";
  if (rank <= cutoffs.B) return "B";
  if (rank <= cutoffs.C) return "C";
  return "D";
}

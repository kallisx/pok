import { RAID_CUTOFFS, RAID_MIN_SCORE } from "../config/tier-cutoffs.ts";
import type { EvolutionLine, PokemonPvPData, RaidRating, Tier } from "../types/pokemon.ts";

type Rated = Pick<RaidRating, "rank" | "score">;

export interface BestRaider {
  member: PokemonPvPData;
  raid: RaidRating;
}

/** Any tier above D is raid-worthy. */
export function raidTier({ rank, score }: Rated): Tier {
  if (rank <= RAID_CUTOFFS.S) return "S";
  if (rank <= RAID_CUTOFFS.A) return "A";
  if (rank <= RAID_CUTOFFS.B) return "B";
  return rank <= RAID_CUTOFFS.C || score >= RAID_MIN_SCORE ? "C" : "D";
}

export function isRaidWorthy({ raid }: Pick<PokemonPvPData, "raid">): boolean {
  return raid !== undefined && raidTier(raid) !== "D";
}

/** Sorts better raid roles first: by tier, then rank, then score. */
export function compareRaids(a: Rated, b: Rated): number {
  const order = (raid: Rated) => "SABCD".indexOf(raidTier(raid));
  return order(a) - order(b) || a.rank - b.rank || b.score - a.score;
}

/** The best raid attacker of the line, or undefined when none is rated. */
export function findBestRaider(
  line: EvolutionLine,
  includeShadow: boolean,
): BestRaider | undefined {
  let best: BestRaider | undefined;
  for (const member of line.members) {
    const { raid } = member;
    if (!raid || (member.shadow && !includeShadow)) continue;
    if (!best || compareRaids(raid, best.raid) < 0) best = { member, raid };
  }
  return best;
}

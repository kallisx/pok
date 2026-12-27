import type { EvolutionLine, PokemonPvPData, Tier } from "../types/pokemon.ts";
import { findBestMember } from "./line-ranking.ts";
import { findBestRaider, raidTier } from "./raids.ts";
import type { Column } from "./settings.ts";

export interface BestStop {
  member: PokemonPvPData;
  tier: Tier;
}

/** Where to stop evolving: the member with the best tier in the visible columns, if any is above D. */
export function findBestStop(
  line: EvolutionLine,
  includeShadow: boolean,
  columns: readonly Column[],
): BestStop | undefined {
  let best: BestStop | undefined;
  for (const column of columns) {
    let found: BestStop | undefined;
    if (column === "raid") {
      const raider = findBestRaider(line, includeShadow);
      if (raider) found = { member: raider.member, tier: raidTier(raider.raid) };
    } else {
      const result = findBestMember(line, column, includeShadow);
      if (result) found = { member: result.member, tier: result.ranking.tier };
    }
    if (found && found.tier !== "D" && (!best || "SABC".indexOf(found.tier) < "SABC".indexOf(best.tier))) {
      best = found;
    }
  }
  return best;
}

/** Everything on the way from a Pokémon to one of its evolutions, both included. */
export function findPath(
  line: EvolutionLine,
  from: PokemonPvPData,
  to: PokemonPvPData,
): PokemonPvPData[] {
  const path = [to];
  for (let step = to; step !== from; ) {
    const parent = line.members.find(({ speciesId }) => speciesId === step.evolvesFrom);
    if (!parent) return [from, to];
    path.unshift(parent);
    step = parent;
  }
  return path;
}

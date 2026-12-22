import type { EvolutionLine, League, LeagueRanking, PokemonPvPData } from "../types/pokemon.ts";

export type RankedResult = Extract<LeagueRanking, { status: "ranked" }>;

export interface BestMember {
  member: PokemonPvPData;
  ranking: RankedResult;
}

/** The highest-ranked member of the line, or undefined when none is ranked. */
export function findBestMember(
  line: EvolutionLine,
  league: League,
  includeShadow: boolean,
): BestMember | undefined {
  let best: BestMember | undefined;
  for (const member of line.members) {
    const ranking = member.leagues[league];
    if (ranking.status !== "ranked" || (member.shadow && !includeShadow)) continue;
    if (!best || ranking.rank < best.ranking.rank) best = { member, ranking };
  }
  return best;
}

/**
 * What a row shows when no member is ranked: "ineligible" only if that applies
 * to every member considered.
 */
export function fallbackRanking(
  line: EvolutionLine,
  league: League,
  includeShadow: boolean,
): LeagueRanking {
  const statuses = line.members
    .filter((member) => includeShadow || !member.shadow)
    .map((member) => member.leagues[league].status);
  if (statuses.includes("missing")) return { status: "missing" };
  return { status: statuses.every((status) => status === "ineligible") ? "ineligible" : "unranked" };
}

/** The Pokémon itself and everything it can still evolve into. */
export function reachableMembers(line: EvolutionLine, member: PokemonPvPData): PokemonPvPData[] {
  return [
    member,
    ...line.members
      .filter((other) => other.evolvesFrom === member.speciesId)
      .flatMap((child) => reachableMembers(line, child)),
  ];
}

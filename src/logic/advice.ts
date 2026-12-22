import { LEAGUES, type EvolutionLine, type League, type PokemonPvPData } from "../types/pokemon.ts";
import { matchesQuery, normalize, queryWords } from "./filters.ts";
import { findBestMember, type RankedResult } from "./line-ranking.ts";

/** With more partial matches than this, the query is too vague for direct answers. */
const MAX_PARTIAL_MATCHES = 3;

export interface Recommendation {
  target: PokemonPvPData;
  results: { league: League; ranking: RankedResult }[];
}

export interface Advice {
  member: PokemonPvPData;
  canEvolve: boolean;
  /** One entry per Pokémon worth having. Empty when nothing is above D. */
  recommendations: Recommendation[];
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

export function adviseOn(line: EvolutionLine, member: PokemonPvPData): Advice {
  const members = reachableMembers(line, member);
  const byTarget = new Map<PokemonPvPData, Recommendation>();
  for (const league of LEAGUES) {
    // Shadow Pokémon only reach Shadow evolutions, so nothing needs excluding here.
    const best = findBestMember({ ...line, members }, league, true);
    if (!best || best.ranking.tier === "D") continue;
    const entry = byTarget.get(best.member) ?? { target: best.member, results: [] };
    entry.results.push({ league, ranking: best.ranking });
    byTarget.set(best.member, entry);
  }
  return { member, canEvolve: members.length > 1, recommendations: [...byTarget.values()] };
}

/** Direct answers for the Pokémon the query names, or none if it is too vague. */
export function findAdvice(lines: EvolutionLine[], query: string, includeShadow: boolean): Advice[] {
  const words = queryWords(query);
  if (words.length === 0) return [];

  const wantsShadow = words.includes("shadow");
  const matches = lines.flatMap((line) =>
    line.members
      .filter((member) => matchesQuery(member, query))
      .filter((member) => (wantsShadow ? member.shadow : includeShadow || !member.shadow))
      .map((member) => ({ line, member })),
  );

  const isNumber = /^\d+$/.test(words.join(""));
  const wanted = words.filter((word) => word !== "shadow").join("");
  const exact = isNumber
    ? matches
    : matches.filter(({ member }) => normalize(member.name.replace(/\(.*/, "")) === wanted);

  const chosen =
    exact.length > 0 ? exact : matches.length <= MAX_PARTIAL_MATCHES ? matches : [];
  return chosen.map(({ line, member }) => adviseOn(line, member));
}

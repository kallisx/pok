import { LEAGUES, type EvolutionLine, type PokemonPvPData } from "../types/pokemon.ts";
import { findBestMember } from "./line-ranking.ts";
import { findBestRaider, isRaidWorthy } from "./raids.ts";
import { findBestSpecialty } from "./roles.ts";
import type { Column } from "./settings.ts";

export interface LineDetails {
  /** The best member in each column. */
  best: Map<Column, PokemonPvPData>;
  /** Worth reading, most useful first. Never empty. */
  main: PokemonPvPData[];
  /** Nothing above D and not the best in any column. */
  rest: PokemonPvPData[];
}

/** Puts the forms that matter in the visible columns first. */
export function arrangeDetails(
  line: EvolutionLine,
  includeShadow: boolean,
  columns: readonly Column[],
): LineDetails {
  const leagues = LEAGUES.filter((league) => columns.includes(league));
  const best = new Map<Column, PokemonPvPData>();
  for (const column of columns) {
    const found =
      column === "raid" ? findBestRaider(line, includeShadow) : findBestMember(line, column, includeShadow);
    if (found) best.set(column, found.member);
  }

  const isUseful = (member: PokemonPvPData) =>
    (columns.includes("raid") && isRaidWorthy(member)) ||
    findBestSpecialty(member, leagues) !== undefined ||
    leagues.some((league) => {
      const ranking = member.leagues[league];
      return ranking.status === "ranked" && ranking.tier !== "D";
    });
  const timesBest = (member: PokemonPvPData) =>
    [...best.values()].filter((other) => other === member).length;

  const main = line.members
    .filter((member) => timesBest(member) > 0 || isUseful(member))
    .sort((a, b) => timesBest(b) - timesBest(a) || Number(isUseful(b)) - Number(isUseful(a)));
  if (main.length === 0) return { best, main: line.members, rest: [] };
  return { best, main, rest: line.members.filter((member) => !main.includes(member)) };
}

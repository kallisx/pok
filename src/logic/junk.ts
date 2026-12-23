import { LEAGUES, type EvolutionLine, type PokemonPvPData } from "../types/pokemon.ts";
import { reachableMembers } from "./line-ranking.ts";
import { isRaidWorthy } from "./raids.ts";
import { findBestSpecialty } from "./roles.ts";

/** Tags that keep individually valuable Pokémon out of the search text. */
const SEARCH_EXCLUSIONS = [
  "shiny",
  "shadow",
  "favorite",
  "lucky",
  "costume",
  "legendary",
  "mythical",
  "dynamax",
  "gigantamax",
  "@special",
  "xxl",
  "xxs",
  "4*",
];

/**
 * True only when neither the Pokémon nor anything it can become has a known use:
 * nothing above D in any league, no top role in battle, no raid role, and no other reason to keep it.
 */
export function isJunk(line: EvolutionLine, member: PokemonPvPData): boolean {
  return reachableMembers(line, member).every(
    (candidate) =>
      !isRaidWorthy(candidate) &&
      !findBestSpecialty(candidate) &&
      !candidate.keep?.length &&
      LEAGUES.every((league) => {
        const ranking = candidate.leagues[league];
        if (ranking.status === "missing") return false;
        return ranking.status !== "ranked" || ranking.tier === "D";
      }),
  );
}

export function junkMembers(line: EvolutionLine, includeShadow: boolean): PokemonPvPData[] {
  return line.members.filter(
    (member) => (includeShadow || !member.shadow) && isJunk(line, member),
  );
}

/** The line reduced to its junk, so that a useful relative does not hide how weak it is. */
export function junkPart(line: EvolutionLine, includeShadow: boolean): EvolutionLine {
  return { ...line, members: junkMembers(line, includeShadow) };
}

/** [1, 2, 3, 7] becomes "1-3,7". */
export function formatRanges(numbers: number[]): string {
  const ranges: [start: number, end: number][] = [];
  for (const number of numbers.toSorted((a, b) => a - b)) {
    const last = ranges.at(-1);
    if (last && number <= last[1] + 1) last[1] = number;
    else ranges.push([number, number]);
  }
  return ranges.map(([start, end]) => (start === end ? start : `${start}-${end}`)).join(",");
}

/**
 * Text for Pokémon GO's storage search. The game cannot tell forms apart by
 * number, so a number is used only if every normal form with it is junk.
 */
export function junkSearchText(lines: EvolutionLine[]): string {
  const junk = new Set<number>();
  const useful = new Set<number>();
  for (const line of lines) {
    for (const member of line.members) {
      if (!member.shadow) (isJunk(line, member) ? junk : useful).add(member.dex);
    }
  }
  const numbers = [...junk].filter((dex) => !useful.has(dex));
  if (numbers.length === 0) return "";
  // Commas bind tighter than "&" in the game's search.
  return [formatRanges(numbers), ...SEARCH_EXCLUSIONS.map((term) => `!${term}`)].join("&");
}

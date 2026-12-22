import type { EvolutionLine, League, PokemonPvPData, Tier } from "../types/pokemon.ts";
import { LEAGUES } from "../types/pokemon.ts";
import { junkMembers } from "./junk.ts";
import { findBestMember } from "./line-ranking.ts";

export interface ViewOptions {
  query: string;
  show: "all" | "junk";
  league: League | "any";
  minTier: Tier | "any";
  includeShadow: boolean;
  sort: League | "dex";
}

const TIER_ORDER: Tier[] = ["S", "A", "B", "C", "D"];

/** "Farfetch'd (Galarian)" becomes "farfetchdgalarian". */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^a-z0-9♀♂]/g, "");
}

export function queryWords(query: string): string[] {
  return query.split(/\s+/).map(normalize).filter(Boolean);
}

/** A number matches the Pokédex number exactly. Words may match any part of the name. */
export function matchesQuery(member: PokemonPvPData, query: string): boolean {
  const words = queryWords(query);
  if (words.length === 1 && /^\d+$/.test(words[0]!)) return member.dex === Number(words[0]);
  const name = normalize(member.name);
  return words.every((word) => name.includes(word));
}

function meetsTier(line: EvolutionLine, options: ViewOptions): boolean {
  if (options.minTier === "any") return true;
  const limit = TIER_ORDER.indexOf(options.minTier);
  const leagues = options.league === "any" ? LEAGUES : [options.league];
  return leagues.some((league) => {
    const best = findBestMember(line, league, options.includeShadow);
    return best !== undefined && TIER_ORDER.indexOf(best.ranking.tier) <= limit;
  });
}

/** Expects lines in Pokédex order and returns the ones to show, in display order. */
export function selectLines(lines: EvolutionLine[], options: ViewOptions): EvolutionLine[] {
  const selected = lines.filter((line) => {
    // The junk view has its own rule, so the minimum tier does not apply there.
    const candidates =
      options.show === "junk" ? junkMembers(line, options.includeShadow) : line.members;
    return (
      candidates.some((member) => matchesQuery(member, options.query)) &&
      (options.show === "junk" || meetsTier(line, options))
    );
  });

  const { sort, includeShadow } = options;
  if (sort === "dex") return selected;
  const rankOf = (line: EvolutionLine) =>
    findBestMember(line, sort, includeShadow)?.ranking.rank ?? Number.MAX_SAFE_INTEGER;
  return selected.sort((a, b) => rankOf(a) - rankOf(b));
}

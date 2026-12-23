import type { EvolutionLine, League, PokemonPvPData, Tier } from "../types/pokemon.ts";
import { junkPart } from "./junk.ts";
import { findBestMember } from "./line-ranking.ts";
import { compareRaids, findBestRaider, raidTier } from "./raids.ts";
import { junkRules, visibleLeagues, type Settings } from "./settings.ts";

export interface ViewOptions {
  query: string;
  show: "all" | "junk";
  league: League | "any" | "raid";
  minTier: Tier | "any";
  includeShadow: boolean;
  sort: League | "dex" | "raid";
  settings: Settings;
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
  const leagues =
    options.league === "any" ? visibleLeagues(options.settings) : [options.league];
  // Without visible leagues, raids are all that is left to filter by.
  if (options.league === "raid" || leagues.length === 0) {
    const best = findBestRaider(line, options.includeShadow);
    return best !== undefined && TIER_ORDER.indexOf(raidTier(best.raid)) <= limit;
  }
  return leagues.some((league) => {
    if (league === "raid") return false;
    const best = findBestMember(line, league, options.includeShadow);
    return best !== undefined && TIER_ORDER.indexOf(best.ranking.tier) <= limit;
  });
}

/** Expects lines in Pokédex order and returns the ones to show, in display order. */
export function selectLines(lines: EvolutionLine[], options: ViewOptions): EvolutionLine[] {
  const { sort, includeShadow } = options;
  const isJunkView = options.show === "junk";
  const rules = junkRules(options.settings);
  // What the row stands for: the whole line, or only its junk.
  const shown = new Map(
    lines.map((line) => [line, isJunkView ? junkPart(line, includeShadow, rules) : line]),
  );
  const selected = lines.filter(
    (line) =>
      shown.get(line)!.members.some((member) => matchesQuery(member, options.query)) &&
      // The junk view has its own rule, so the minimum tier does not apply there.
      (isJunkView || meetsTier(line, options)),
  );

  if (sort === "dex") return selected;
  if (sort === "raid") {
    const unrated = { rank: Number.MAX_SAFE_INTEGER, score: 0 };
    const raidOf = (line: EvolutionLine) => findBestRaider(shown.get(line)!, includeShadow)?.raid ?? unrated;
    return selected.sort((a, b) => compareRaids(raidOf(a), raidOf(b)));
  }
  const rankOf = (line: EvolutionLine) =>
    findBestMember(shown.get(line)!, sort, includeShadow)?.ranking.rank ?? Number.MAX_SAFE_INTEGER;
  return selected.sort((a, b) => rankOf(a) - rankOf(b));
}

import {
  LEAGUES,
  type BaseStats,
  type EvolutionLine,
  type League,
  type LeagueRanking,
  type PokemonPvPData,
} from "../types/pokemon.ts";
import { matchesQuery, normalize, queryWords } from "./filters.ts";
import { rankIvs, type IvRank } from "./iv.ts";
import { reachableMembers, type RankedResult } from "./line-ranking.ts";

export type IvVerdict = "Excellent" | "Good" | "Fair" | "Weak";

const MAX_CANDIDATES = 50;
const LEVEL_WITHOUT_XL = 40;

export interface LeagueEvaluation {
  league: League;
  ranking: LeagueRanking;
  /** Only for ranked Pokémon. */
  iv?: IvRank;
}

export interface MemberEvaluation {
  member: PokemonPvPData;
  leagues: LeagueEvaluation[];
}

export interface BestUse {
  member: PokemonPvPData;
  league: League;
  ranking: RankedResult;
  iv: IvRank;
}

export interface Candidate {
  line: EvolutionLine;
  member: PokemonPvPData;
}

export function verdictFor(percent: number): IvVerdict {
  if (percent >= 98) return "Excellent";
  if (percent >= 96) return "Good";
  return percent >= 94 ? "Fair" : "Weak";
}

/**
 * PvPoke's tier assumes levels above 40, which the user has ruled out. The data
 * does not flag Master League, because there it applies to every Pokémon.
 */
export function tierNeedsXL(league: League, ranking: RankedResult, maxLevel: number): boolean {
  return maxLevel <= LEVEL_WITHOUT_XL && (league === "master" || ranking.needsXL);
}

/** Pokémon the search text may mean, exact names first. */
export function findCandidates(lines: EvolutionLine[], query: string): Candidate[] {
  const words = queryWords(query);
  if (words.length === 0) return [];
  const wanted = words.filter((word) => word !== "shadow").join("");
  const isExact = ({ member }: Candidate) =>
    normalize(member.name.replace(/\(.*/, "")) === wanted ? 0 : 1;
  return lines
    .flatMap((line) => line.members.map((member) => ({ line, member })))
    .filter(({ member }) => member.released && matchesQuery(member, query))
    .sort((a, b) => isExact(a) - isExact(b))
    .slice(0, MAX_CANDIDATES);
}

/** Evolving keeps the IVs, so every reachable evolution is evaluated too. */
export function evaluateIvs(
  { line, member }: Candidate,
  ivs: BaseStats,
  maxLevel: number,
  shownLeagues: readonly League[] = LEAGUES,
): MemberEvaluation[] {
  return reachableMembers(line, member)
    .filter(({ released }) => released)
    .map((target) => ({
      member: target,
      leagues: shownLeagues.map((league) => {
        const ranking = target.leagues[league];
        return ranking.status === "ranked"
          ? { league, ranking, iv: rankIvs(target.stats, ivs, league, maxLevel) }
          : { league, ranking };
      }),
    }));
}

/**
 * The most useful league and evolution above D tier. A better tier outweighs a
 * small IV shortfall, but leagues where the IVs are weak come last.
 */
export function findBestUse(
  evaluations: MemberEvaluation[],
  maxLevel: number,
): BestUse | undefined {
  const isWeak = (use: BestUse) => (verdictFor(use.iv.percent) === "Weak" ? 1 : 0);
  return evaluations
    .flatMap(({ member, leagues }) =>
      leagues.flatMap(({ league, ranking, iv }) =>
        ranking.status === "ranked" &&
        ranking.tier !== "D" &&
        iv &&
        !tierNeedsXL(league, ranking, maxLevel)
          ? [{ member, league, ranking, iv }]
          : [],
      ),
    )
    .sort(
      (a, b) =>
        isWeak(a) - isWeak(b) ||
        "SABC".indexOf(a.ranking.tier) - "SABC".indexOf(b.ranking.tier) ||
        b.iv.percent - a.iv.percent,
    )[0];
}

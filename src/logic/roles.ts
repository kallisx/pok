import { LEAGUES, ROLES, type League, type PokemonPvPData, type Role, type Tier } from "../types/pokemon.ts";
import type { RankedResult } from "./line-ranking.ts";
import { tierForRank } from "./tiers.ts";

const MAX_ROLES = 2;

export interface RoleResult {
  role: Role;
  /** Position in PvPoke's ranking for this role. */
  rank: number;
  tier: Tier;
}

export interface Specialty extends RoleResult {
  league: League;
}

/**
 * The roles a Pokémon is good at, best first. B is enough, except that a D-tier
 * Pokémon must be among the best for the role to make up for the rest.
 */
export function bestRoles(league: League, { roleRanks, tier: overall }: RankedResult): RoleResult[] {
  if (!roleRanks) return [];
  const wanted = overall === "D" ? "SA" : "SAB";
  return ROLES.map((role) => ({
    role,
    rank: roleRanks[role],
    tier: tierForRank(league, roleRanks[role]),
  }))
    .filter(({ tier }) => wanted.includes(tier))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, MAX_ROLES);
}

/** The top role of a Pokémon that is only D overall in that league. */
export function findSpecialty(league: League, ranking: RankedResult): Specialty | undefined {
  const best = bestRoles(league, ranking)[0];
  return best && ranking.tier === "D" ? { ...best, league } : undefined;
}

/** The best specialty in any of the leagues. */
export function findBestSpecialty(
  member: PokemonPvPData,
  leagues: readonly League[] = LEAGUES,
): Specialty | undefined {
  return leagues.flatMap((league) => {
    const ranking = member.leagues[league];
    const specialty = ranking.status === "ranked" ? findSpecialty(league, ranking) : undefined;
    return specialty ? [specialty] : [];
  }).sort((a, b) => a.rank - b.rank)[0];
}

import { tierForRank } from "../logic/tiers.ts";
import { combineLines } from "./evolutions.ts";
import {
  ROLES,
  type Role,
  type EvolutionLine,
  type EvolutionLineEntry,
  type League,
  type LeagueRanking,
  type MetadataFile,
  type PokemonMember,
  type PokemonPvPData,
  type RankingsFile,
} from "../types/pokemon.ts";

/** Combines the two data files and gives every Pokémon one status per league. */
export function combineData(pokemon: PokemonMember[], file: RankingsFile): PokemonPvPData[] {
  const createLookup = (league: League) => {
    // Typed as always present, but the file comes from the network.
    const entries = file.leagues[league] as RankingsFile["leagues"][League] | undefined;
    const rankById = new Map(entries?.map((entry, index) => [entry.id, index + 1]));
    const ineligible = new Set(file.ineligible[league]);
    const moveName = (id: string) => file.moveNames[id] ?? id;

    return (member: PokemonMember): LeagueRanking => {
      if (!entries) return { status: "missing" };
      const rank = rankById.get(member.speciesId);
      if (rank === undefined) {
        if (!member.released) return { status: "unreleased" };
        return { status: ineligible.has(member.speciesId) ? "ineligible" : "unranked" };
      }
      const entry = entries[rank - 1]!;
      const fastId = entry.moves[0];
      const fast = fastId === undefined ? undefined : file.fastMoves[fastId];
      return {
        status: "ranked",
        rank,
        score: entry.score,
        tier: tierForRank(league, rank),
        moves: entry.moves.map(moveName),
        exclusiveMoves: (entry.exclusive ?? []).map(moveName),
        ...(fast && { fastMove: { name: moveName(fastId!), ...fast } }),
        ...(entry.roles && {
          roleRanks: Object.fromEntries(
            ROLES.map((role, index) => [role, entry.roles![index]!]),
          ) as Record<Role, number>,
        }),
        needsXL: entry.xl ?? false,
      };
    };
  };

  const great = createLookup("great");
  const ultra = createLookup("ultra");
  const master = createLookup("master");
  return pokemon.map((member) => ({
    ...member,
    leagues: { great: great(member), ultra: ultra(member), master: master(member) },
  }));
}

async function getJson<T>(name: string): Promise<T> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${name}`, {
    // Always check for a newer version, so the four files stay in step.
    cache: "no-cache",
  });
  if (!response.ok) throw new Error(`${name} returned ${response.status}`);
  return (await response.json()) as T;
}

export async function loadData(): Promise<{ lines: EvolutionLine[]; metadata: MetadataFile }> {
  const [pokemon, lines, rankings, metadata] = await Promise.all([
    getJson<PokemonMember[]>("pokemon.json"),
    getJson<EvolutionLineEntry[]>("lines.json"),
    getJson<RankingsFile>("rankings.json"),
    getJson<MetadataFile>("metadata.json"),
  ]);
  return { lines: combineLines(lines, combineData(pokemon, rankings)), metadata };
}

import {
  ROLES,
  type League,
  type PokemonMember,
  type RankingEntry,
  type RankingsFile,
} from "../src/types/pokemon.ts";
import type { GameMaster, SourcePokemon, SourceRanking } from "./pvpoke-types.ts";

/** Mega Evolutions are out of scope; "duplicate" marks PvPoke's second copy of Swalot. */
const EXCLUDED_TAGS = ["mega", "supermega", "duplicate"];

/** Placeholder PvPoke uses when a Pokémon has only one charged move. */
export const NO_MOVE = "none";

/** Only purified Pokémon know Return, but PvPoke does not list it as an elite move. */
const PURIFIED_MOVE = "RETURN";

const CP_KEYS: Record<League, string> = {
  great: "cp1500",
  ultra: "cp2500",
  master: "cp10000",
};

export function isSupported(pokemon: SourcePokemon): boolean {
  return !pokemon.tags?.some((tag) => EXCLUDED_TAGS.includes(tag));
}

/** "Marowak (Alolan) (Shadow)" has the form "Alolan". */
function formFromName(name: string): string | undefined {
  const labels = [...name.matchAll(/\(([^)]+)\)/g)].map((match) => match[1]!);
  return labels.find((label) => label !== "Shadow");
}

export function buildPokemon(gameMaster: GameMaster): PokemonMember[] {
  return gameMaster.pokemon
    .filter(isSupported)
    .map((source) => {
      const form = formFromName(source.speciesName);
      return {
        speciesId: source.speciesId,
        name: source.speciesName,
        dex: source.dex,
        stats: source.baseStats,
        types: source.types.filter((type) => type !== "none"),
        ...(source.family?.parent && { evolvesFrom: source.family.parent }),
        ...(form && { form }),
        shadow: source.tags?.includes("shadow") ?? false,
        released: source.released,
        ...(source.thirdMoveCost && { secondMoveCost: source.thirdMoveCost }),
      };
    })
    .sort((a, b) => a.dex - b.dex || (a.speciesId < b.speciesId ? -1 : 1));
}

/** Raw role scores cannot be compared between roles, so they become ranks. */
function rankRoles(rankings: SourceRanking[]): (ranking: SourceRanking) => number[] | undefined {
  const sorted = ROLES.map((_, index) =>
    rankings.map(({ scores }) => scores?.[index] ?? 0).sort((a, b) => b - a),
  );
  return ({ scores }) =>
    scores && sorted.map((all, index) => 1 + all.findIndex((score) => score <= scores[index]!));
}

function buildEntry(
  ranking: SourceRanking,
  source: SourcePokemon,
  league: League,
  roles: number[] | undefined,
): RankingEntry {
  const moves = ranking.moveset.filter((move) => move !== NO_MOVE);
  const special = [...(source.eliteMoves ?? []), ...(source.legacyMoves ?? []), PURIFIED_MOVE];
  const exclusive = moves.filter((move) => special.includes(move));
  const level = source.defaultIVs?.[CP_KEYS[league]]?.[0] ?? 0;
  return {
    id: ranking.speciesId,
    score: ranking.score,
    moves,
    ...(exclusive.length > 0 && { exclusive }),
    ...(roles && { roles }),
    ...(level > 40 && { xl: true as const }),
  };
}

/** Expects source data that has passed validateSource. */
export function buildRankings(
  gameMaster: GameMaster,
  rankings: Record<League, SourceRanking[]>,
): RankingsFile {
  const byId = new Map(gameMaster.pokemon.map((pokemon) => [pokemon.speciesId, pokemon]));
  const build = (league: League) => {
    const rolesOf = rankRoles(rankings[league]);
    return rankings[league].map((ranking) =>
      buildEntry(ranking, byId.get(ranking.speciesId)!, league, rolesOf(ranking)),
    );
  };

  const leagues = { great: build("great"), ultra: build("ultra"), master: build("master") };
  const usedMoves = new Set(Object.values(leagues).flat().flatMap((entry) => entry.moves));

  return {
    moveNames: Object.fromEntries(
      gameMaster.moves
        .filter((move) => usedMoves.has(move.moveId))
        .map((move) => [move.moveId, move.name]),
    ),
    fastMoves: Object.fromEntries(
      gameMaster.moves
        .filter((move) => usedMoves.has(move.moveId) && move.energyGain > 0)
        .map(({ moveId, type, power }) => [moveId, { type, power }]),
    ),
    leagues,
    ineligible: {
      // PvPoke's list also names a few identifiers that are not in its game master.
      great: gameMaster.greatLeagueIneligible.filter((id) => byId.has(id)),
      ultra: [],
      master: [],
    },
  };
}

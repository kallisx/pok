import {
  LEAGUES,
  type EvolutionLineEntry,
  type League,
  type PokemonMember,
  type RankingsFile,
} from "../src/types/pokemon.ts";
import type { EvolutionOverrides } from "./build-evolutions.ts";
import { isSupported, NO_MOVE } from "./process-rankings.ts";
import type { GameMaster, SourceRanking } from "./pvpoke-types.ts";

const MAX_DROP = 0.1;

function duplicates(ids: string[]): string[] {
  return ids.filter((id, index) => ids.indexOf(id) !== index);
}

/** Returns every problem found in the downloaded files. An empty list means they are usable. */
export function validateSource(
  gameMaster: GameMaster,
  rankings: Record<League, SourceRanking[]>,
): string[] {
  if (
    !Array.isArray(gameMaster?.pokemon) ||
    !Array.isArray(gameMaster.moves) ||
    !Array.isArray(gameMaster.greatLeagueIneligible)
  ) {
    return ["game master: unexpected structure"];
  }

  const errors: string[] = [];
  for (const pokemon of gameMaster.pokemon) {
    if (
      !pokemon.speciesId ||
      !pokemon.speciesName ||
      !Number.isInteger(pokemon.dex) ||
      typeof pokemon.released !== "boolean"
    ) {
      errors.push(`game master: incomplete entry ${pokemon.speciesId ?? "(no id)"}`);
    }
  }
  for (const id of duplicates(gameMaster.pokemon.map((pokemon) => pokemon.speciesId))) {
    errors.push(`game master: duplicate ${id}`);
  }

  const supported = new Map(
    gameMaster.pokemon.filter(isSupported).map((pokemon) => [pokemon.speciesId, pokemon]),
  );
  const moveIds = new Set(gameMaster.moves.map((move) => move.moveId));

  for (const league of LEAGUES) {
    const entries = rankings[league];
    if (!Array.isArray(entries) || entries.length === 0) {
      errors.push(`${league}: no rankings`);
      continue;
    }
    for (const id of duplicates(entries.map((entry) => entry.speciesId))) {
      errors.push(`${league}: duplicate ${id}`);
    }
    entries.forEach((entry, index) => {
      const where = `${league}: ${entry.speciesId}`;
      const pokemon = supported.get(entry.speciesId);
      if (!pokemon) errors.push(`${where} is missing from the game master`);
      else if (!pokemon.released) errors.push(`${where} is ranked but unreleased`);

      if (!Number.isFinite(entry.score) || entry.score < 0 || entry.score > 100) {
        errors.push(`${where} has invalid score ${entry.score}`);
      }
      // Rank is taken from the position in the list, so the list must be sorted.
      const previous = entries[index - 1];
      if (previous && previous.score < entry.score) {
        errors.push(`${where} is out of order`);
      }
      if (!Array.isArray(entry.moveset) || entry.moveset.length === 0) {
        errors.push(`${where} has no moveset`);
        return;
      }
      for (const move of entry.moveset) {
        if (move !== NO_MOVE && !moveIds.has(move)) errors.push(`${where} has unknown move ${move}`);
      }
    });
  }
  return errors;
}

/** Guards against publishing a partial source update. */
export function validateAgainstPrevious(next: RankingsFile, previous: RankingsFile): string[] {
  return LEAGUES.flatMap((league) => {
    const before = previous.leagues[league].length;
    const after = next.leagues[league].length;
    return after < before * (1 - MAX_DROP)
      ? [`${league}: ranked Pokémon fell from ${before} to ${after}`]
      : [];
  });
}

export function validateOverrides(
  pokemon: PokemonMember[],
  { parents, merge }: EvolutionOverrides,
): string[] {
  const known = new Set(pokemon.map((member) => member.speciesId));
  const used = [
    ...parents.flatMap(({ id, parent }) => (parent === null ? [id] : [id, parent])),
    ...merge.flatMap(({ ids }) => ids),
  ];
  return used.filter((id) => !known.has(id)).map((id) => `evolution override: unknown ${id}`);
}

/** Every released Pokémon must appear in exactly one line. */
export function validateLines(pokemon: PokemonMember[], lines: EvolutionLineEntry[]): string[] {
  const listed = lines.flatMap((line) => line.members);
  const listedSet = new Set(listed);
  return [
    ...duplicates(listed).map((id) => `evolution lines: ${id} appears more than once`),
    ...pokemon
      .filter((member) => member.released && !listedSet.has(member.speciesId))
      .map((member) => `evolution lines: ${member.speciesId} is missing`),
  ];
}

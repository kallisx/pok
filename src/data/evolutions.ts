import type { EvolutionLine, EvolutionLineEntry, PokemonPvPData } from "../types/pokemon.ts";

export function combineLines(
  entries: EvolutionLineEntry[],
  pokemon: PokemonPvPData[],
): EvolutionLine[] {
  const byId = new Map(pokemon.map((member) => [member.speciesId, member]));
  return entries.map((entry) => ({
    ...entry,
    members: entry.members.map((id) => {
      const member = byId.get(id);
      if (!member) throw new Error(`Unknown Pokémon ${id} in line ${entry.lineId}`);
      return member;
    }),
  }));
}

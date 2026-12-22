import type { EvolutionLine, PokemonPvPData } from "../types/pokemon.ts";

/** "Oddish → Gloom → Bellossom / Vileplume": stages by arrow, branches by slash. */
export function lineLabel(line: EvolutionLine): string {
  const members = line.members.filter((member) => !member.shadow);
  const byId = new Map(members.map((member) => [member.speciesId, member]));

  const stageOf = (member: PokemonPvPData): number => {
    const parent = member.evolvesFrom && byId.get(member.evolvesFrom);
    return parent ? stageOf(parent) + 1 : 0;
  };

  const stages: string[][] = [];
  for (const member of members) (stages[stageOf(member)] ??= []).push(member.name);
  return stages.map((names) => names.join(" / ")).join(" → ");
}

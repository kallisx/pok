// Collects reasons to keep a Pokémon that rankings cannot show.
import type { KeepReason, PokemonMember, RaidRating } from "../src/types/pokemon.ts";
import type { GameMaster } from "./pvpoke-types.ts";

export interface KeepOverride {
  ids: string[];
  reason: KeepReason;
}

const TAG_REASONS: Record<string, KeepReason> = {
  legendary: "legendary",
  mythical: "mythical",
  ultrabeast: "ultra-beast",
  regional: "region-exclusive",
};

/**
 * `source` still has PvPoke's original links, which show the regular parent of
 * regional forms that `corrected` has unlinked.
 */
export function addKeepInfo(
  corrected: PokemonMember[],
  source: PokemonMember[],
  gameMaster: GameMaster,
  raids: Map<string, RaidRating>,
  overrides: KeepOverride[],
): PokemonMember[] {
  const reasons = new Map<string, Set<KeepReason>>();
  const add = (id: string, reason: KeepReason) =>
    reasons.set(id, (reasons.get(id) ?? new Set()).add(reason));

  for (const { ids, reason } of overrides) for (const id of ids) add(id, reason);

  const megaDex = new Set<number>();
  for (const pokemon of gameMaster.pokemon) {
    for (const tag of pokemon.tags ?? []) {
      const reason = TAG_REASONS[tag];
      if (reason) add(pokemon.speciesId, reason);
      if (tag === "mega" || tag === "supermega") megaDex.add(pokemon.dex);
    }
  }

  const sourceParent = new Map(source.map((member) => [member.speciesId, member.evolvesFrom]));
  for (const member of corrected) {
    if (megaDex.has(member.dex)) add(member.speciesId, "mega");
    if (!member.released && member.evolvesFrom) add(member.evolvesFrom, "future-evolution");
    const regularParent = member.regionalBranch && sourceParent.get(member.speciesId);
    if (regularParent) add(regularParent, "event-evolution");
  }

  return corrected.map((member) => {
    const keep = reasons.get(member.speciesId);
    const raid = raids.get(member.speciesId);
    return { ...member, ...(keep && { keep: [...keep] }), ...(raid && { raid }) };
  });
}

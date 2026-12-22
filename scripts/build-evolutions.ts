import type { EvolutionLineEntry, PokemonMember } from "../src/types/pokemon.ts";

export interface EvolutionOverrides {
  parents: { id: string; parent: string | null; reason: string }[];
  merge: { ids: string[]; reason: string }[];
}

const REGIONAL_FORMS = ["Alolan", "Galarian", "Hisuian", "Paldean"];
const SHADOW_SUFFIX = "_shadow";

const isRegional = (member: PokemonMember) =>
  member.form !== undefined && REGIONAL_FORMS.some((region) => member.form!.startsWith(region));

const baseId = (member: PokemonMember) =>
  member.shadow ? member.speciesId.slice(0, -SHADOW_SUFFIX.length) : member.speciesId;

const byDex = (a: PokemonMember, b: PokemonMember) =>
  a.dex - b.dex || (a.speciesId < b.speciesId ? -1 : 1);

/**
 * PvPoke marks a few obtainable Pokémon as unreleased, such as Cosmog and Spewpa.
 * If something that evolves from a Pokémon is released, so is that Pokémon.
 */
function markReleasedAncestors(pokemon: PokemonMember[]): PokemonMember[] {
  const byId = new Map(pokemon.map((member) => [member.speciesId, member]));
  const released = new Set<string>();
  for (const member of pokemon) {
    let current: PokemonMember | undefined = member.released ? member : undefined;
    while (current && !released.has(current.speciesId)) {
      released.add(current.speciesId);
      current = current.evolvesFrom ? byId.get(current.evolvesFrom) : undefined;
    }
  }
  return pokemon.map((member) => ({ ...member, released: released.has(member.speciesId) }));
}

/**
 * Applies overrides to normal and Shadow variants alike. Regional forms of a
 * regular parent are flagged and unlinked, so they start a line of their own:
 * ordinary Koffing should not get credit for Galarian Weezing.
 */
export function correctEvolutions(
  pokemon: PokemonMember[],
  overrides: EvolutionOverrides,
): PokemonMember[] {
  const byId = new Map(pokemon.map((member) => [member.speciesId, member]));
  const parents = new Map(overrides.parents.map(({ id, parent }) => [id, parent]));

  const corrected = pokemon.map((member): PokemonMember => {
    const { evolvesFrom, ...rest } = member;
    const override = parents.get(baseId(member));
    let parentId = evolvesFrom;
    if (override !== undefined) {
      parentId = override === null ? undefined : override + (member.shadow ? SHADOW_SUFFIX : "");
    }

    const parent = parentId === undefined ? undefined : byId.get(parentId);
    // A Shadow Pokémon only evolves from a Shadow Pokémon.
    if (!parent || parent.shadow !== member.shadow) return rest;
    if (isRegional(member) && !isRegional(parent)) return { ...rest, regionalBranch: true };
    return { ...rest, evolvesFrom: parent.speciesId };
  });
  return markReleasedAncestors(corrected);
}

/** Groups corrected Pokémon into evolution lines. Only released members are listed. */
export function buildLines(
  pokemon: PokemonMember[],
  overrides: EvolutionOverrides,
): EvolutionLineEntry[] {
  const normal = pokemon.filter((member) => !member.shadow).sort(byDex);
  const shadowByBase = new Map(
    pokemon.filter((member) => member.shadow).map((member) => [baseId(member), member]),
  );
  const children = Map.groupBy(normal, (member) => member.evolvesFrom);
  const mergeTarget = new Map(
    overrides.merge.flatMap(({ ids }) => ids.map((id) => [id, ids[0]!] as const)),
  );

  const collect = (member: PokemonMember): PokemonMember[] => {
    const shadow = shadowByBase.get(member.speciesId);
    return [
      member,
      ...(shadow ? [shadow] : []),
      ...(children.get(member.speciesId) ?? []).flatMap(collect),
    ];
  };

  const roots = Map.groupBy(
    children.get(undefined) ?? [],
    (root) => mergeTarget.get(root.speciesId) ?? root.speciesId,
  );

  return [...roots]
    .map(([lineId, members]) => ({
      lineId,
      members: members.flatMap(collect).filter((member) => member.released),
    }))
    .filter(({ members }) => members.length > 0)
    .map(({ lineId, members }) => ({
      dex: Math.min(...members.map((member) => member.dex)),
      lineId,
      members: members.map((member) => member.speciesId),
    }))
    .sort((a, b) => a.dex - b.dex || (a.lineId < b.lineId ? -1 : 1));
}

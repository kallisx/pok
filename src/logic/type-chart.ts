const SUPER_EFFECTIVE = 1.60000002384185791015625;
const RESISTED = 0.625;
/** Pokémon GO has no immunity, only a stronger resistance. */
const DOUBLE_RESISTED = 0.390625;

interface Matchups {
  strong: string[];
  weak: string[];
  immune?: string[];
}

/** By attacking type. */
const CHART: Record<string, Matchups> = {
  normal: { strong: [], weak: ["rock", "steel"], immune: ["ghost"] },
  fire: { strong: ["grass", "ice", "bug", "steel"], weak: ["fire", "water", "rock", "dragon"] },
  water: { strong: ["fire", "ground", "rock"], weak: ["water", "grass", "dragon"] },
  electric: { strong: ["water", "flying"], weak: ["electric", "grass", "dragon"], immune: ["ground"] },
  grass: {
    strong: ["water", "ground", "rock"],
    weak: ["fire", "grass", "poison", "flying", "bug", "dragon", "steel"],
  },
  ice: { strong: ["grass", "ground", "flying", "dragon"], weak: ["fire", "water", "ice", "steel"] },
  fighting: {
    strong: ["normal", "ice", "rock", "dark", "steel"],
    weak: ["poison", "flying", "psychic", "bug", "fairy"],
    immune: ["ghost"],
  },
  poison: { strong: ["grass", "fairy"], weak: ["poison", "ground", "rock", "ghost"], immune: ["steel"] },
  ground: {
    strong: ["fire", "electric", "poison", "rock", "steel"],
    weak: ["grass", "bug"],
    immune: ["flying"],
  },
  flying: { strong: ["grass", "fighting", "bug"], weak: ["electric", "rock", "steel"] },
  psychic: { strong: ["fighting", "poison"], weak: ["psychic", "steel"], immune: ["dark"] },
  bug: {
    strong: ["grass", "psychic", "dark"],
    weak: ["fire", "fighting", "poison", "flying", "ghost", "steel", "fairy"],
  },
  rock: { strong: ["fire", "ice", "flying", "bug"], weak: ["fighting", "ground", "steel"] },
  ghost: { strong: ["psychic", "ghost"], weak: ["dark"], immune: ["normal"] },
  dragon: { strong: ["dragon"], weak: ["steel"], immune: ["fairy"] },
  dark: { strong: ["psychic", "ghost"], weak: ["fighting", "dark", "fairy"] },
  steel: { strong: ["ice", "rock", "fairy"], weak: ["fire", "water", "electric", "steel"] },
  fairy: { strong: ["fighting", "dragon", "dark"], weak: ["fire", "poison", "steel"] },
};

/** Damage multiplier of an attack type against a Pokémon's types. */
export function effectiveness(attackType: string, defenderTypes: string[]): number {
  const row = CHART[attackType];
  if (!row) return 1;
  return defenderTypes.reduce((total, type) => {
    if (row.strong.includes(type)) return total * SUPER_EFFECTIVE;
    if (row.weak.includes(type)) return total * RESISTED;
    return row.immune?.includes(type) ? total * DOUBLE_RESISTED : total;
  }, 1);
}

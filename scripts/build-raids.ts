// Rates raid attackers from raw game data, because no published ranking has a
// clear reuse license. Uses the community's standard "comprehensive DPS" cycle
// formula and ranks by ER = (DPS^3 x TDO)^(1/4), which rewards damage first and
// survival second. Assumes level 40, 15/15/15 IVs, best moveset, no weather, and
// a boss weak to the charged move's type.
import type { RaidRating } from "../src/types/pokemon.ts";
import type { GameMaster, SourcePokemon } from "./pvpoke-types.ts";

export interface RaidMove {
  power: number;
  seconds: number;
  energy: number;
  /** Seconds until the damage lands. */
  delay: number;
  type: string;
}

export interface RaidSourceEntry {
  templateId: string;
  data: {
    moveSettings?: {
      movementId: string | number;
      pokemonType: string;
      power?: number;
      durationMs: number;
      energyDelta?: number;
      damageWindowStartMs?: number;
    };
  };
}

const LEVEL_40_CPM = 0.7903;
const BOSS_DEFENSE = 160;
const BOSS_DAMAGE = 900;
const SHADOW_ATTACK = 1.2;
const SHADOW_DEFENSE = 1 / 1.2;
const SAME_TYPE = 1.2;
const SUPER_EFFECTIVE = 1.6;

/** Raid-worthy: this rank or better for some type, or this close to the type's best. */
export const RAID_MAX_RANK = 20;
export const RAID_MIN_SCORE = 75;

/** PvPoke's names for moves that the game file spells differently. */
const MOVE_ALIASES: Record<string, string> = { FUTURE_SIGHT: "FUTURESIGHT" };

export function parseRaidMoves(entries: RaidSourceEntry[]): Map<string, RaidMove> {
  const moves = new Map<string, RaidMove>();
  for (const { templateId, data } of entries) {
    const move = data?.moveSettings;
    if (!move) continue;
    // Newer moves have a number here, but the template always contains the name.
    const id =
      typeof move.movementId === "string"
        ? move.movementId
        : templateId.replace(/^V\d+_MOVE_/, "");
    moves.set(id, {
      power: move.power ?? 0,
      seconds: move.durationMs / 1000,
      energy: move.energyDelta ?? 0,
      delay: (move.damageWindowStartMs ?? 0) / 1000,
      type: move.pokemonType.replace("POKEMON_TYPE_", "").toLowerCase(),
    });
  }
  return moves;
}

export function findRaidMove(
  moves: Map<string, RaidMove>,
  id: string,
  isFast: boolean,
): RaidMove | undefined {
  const name = MOVE_ALIASES[id] ?? id;
  return (isFast ? moves.get(`${name}_FAST`) : undefined) ?? moves.get(name);
}

interface Attacker {
  id: string;
  shadow: boolean;
  type: string;
  strength: number;
  moves: string[];
}

function movesetStrength(pokemon: SourcePokemon, fast: RaidMove, charged: RaidMove): number {
  const shadow = pokemon.tags?.includes("shadow") ?? false;
  const { atk, def, hp } = pokemon.baseStats;
  const attack = (atk + 15) * LEVEL_40_CPM * (shadow ? SHADOW_ATTACK : 1);
  const defense = (def + 15) * LEVEL_40_CPM * (shadow ? SHADOW_DEFENSE : 1);
  const health = Math.floor((hp + 15) * LEVEL_40_CPM);
  const damageTaken = BOSS_DAMAGE / defense;

  const damage = (move: RaidMove) =>
    0.5 *
      move.power *
      (attack / BOSS_DEFENSE) *
      (pokemon.types.includes(move.type) ? SAME_TYPE : 1) *
      (move.type === charged.type ? SUPER_EFFECTIVE : 1) +
    0.5;

  const fastDps = damage(fast) / fast.seconds;
  const chargedDps = damage(charged) / charged.seconds;
  const fastEnergy = fast.energy / fast.seconds;
  let cost = -charged.energy;
  // Full-bar moves waste the energy gained while waiting to use them.
  if (cost >= 100) cost += 0.5 * fast.energy + 0.5 * damageTaken * charged.delay;
  const chargedEnergy = cost / charged.seconds;

  const cycleDps =
    (fastDps * chargedEnergy + chargedDps * fastEnergy) / (chargedEnergy + fastEnergy);
  const leftover = 0.5 * -charged.energy + 0.5 * fast.energy;
  const correction =
    ((chargedDps - fastDps) / (chargedEnergy + fastEnergy)) *
    (0.5 - leftover / health) *
    damageTaken;
  const dps = Math.max(fastDps, cycleDps + correction);
  const totalDamage = (dps * health) / damageTaken;
  return (dps ** 3 * totalDamage) ** 0.25;
}

function bestPerType(pokemon: SourcePokemon, moves: Map<string, RaidMove>): Attacker[] {
  const best = new Map<string, Attacker>();
  for (const chargedId of pokemon.chargedMoves) {
    const charged = findRaidMove(moves, chargedId, false);
    // Nothing is weak to Normal, so Normal attackers have no raid role.
    if (!charged || charged.energy >= 0 || charged.type === "normal") continue;
    for (const fastId of pokemon.fastMoves) {
      const fast = findRaidMove(moves, fastId, true);
      if (!fast) continue;
      const strength = movesetStrength(pokemon, fast, charged);
      if (strength > (best.get(charged.type)?.strength ?? 0)) {
        best.set(charged.type, {
          id: pokemon.speciesId,
          shadow: pokemon.tags?.includes("shadow") ?? false,
          type: charged.type,
          strength,
          moves: [fastId, chargedId],
        });
      }
    }
  }
  return [...best.values()];
}

/** Returns the best raid role of every raid-worthy Pokémon. Megas must be excluded first. */
export function rateRaids(
  pokemon: SourcePokemon[],
  gameMaster: GameMaster,
  moves: Map<string, RaidMove>,
): Map<string, RaidRating> {
  const names = new Map(gameMaster.moves.map((move) => [move.moveId, move.name]));
  const byId = new Map(pokemon.map((entry) => [entry.speciesId, entry]));
  const byType = Map.groupBy(
    pokemon.flatMap((entry) => bestPerType(entry, moves)),
    (attacker) => attacker.type,
  );

  const ratings = new Map<string, RaidRating>();
  for (const [type, attackers] of byType) {
    // Shadows are placed on the normal ranking, so they do not push others down.
    const normal = attackers.filter(({ shadow }) => !shadow).map(({ strength }) => strength);
    const top = Math.max(...normal);
    for (const attacker of attackers) {
      const rank = 1 + normal.filter((strength) => strength > attacker.strength).length;
      const score = Math.round((attacker.strength / top) * 100);
      if (rank > RAID_MAX_RANK && score < RAID_MIN_SCORE) continue;
      const current = ratings.get(attacker.id);
      if (current && (current.rank < rank || (current.rank === rank && current.score >= score))) {
        continue;
      }
      const source = byId.get(attacker.id)!;
      const special = [...(source.eliteMoves ?? []), ...(source.legacyMoves ?? [])];
      ratings.set(attacker.id, {
        type,
        rank,
        score,
        moves: attacker.moves.map((id) => names.get(id) ?? id),
        exclusiveMoves: attacker.moves
          .filter((id) => special.includes(id))
          .map((id) => names.get(id) ?? id),
      });
    }
  }
  return ratings;
}

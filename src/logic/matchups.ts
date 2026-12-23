import type { EvolutionLine, FastMove, League, PokemonPvPData } from "../types/pokemon.ts";
import { findBestBuild, type Build } from "./iv.ts";
import { effectiveness } from "./type-chart.ts";

// Constants from PvPoke's damage calculator (MIT).
const TRAINER_BATTLE_BONUS = 1.2999999523162841796875;
const SAME_TYPE_BONUS = 1.2000000476837158203125;
const SHADOW_ATTACK = 1.2;
const SHADOW_DEFENSE = 0.83333331;

export const OPPONENT_COUNT = 50;
/** What a typical opponent has, whatever level cap the user picks. */
const OPPONENT_MAX_LEVEL = 50;

/** Aegislash changes form in battle, so the plain damage formula is wrong for it. */
const isFormChanger = (member: PokemonPvPData) => member.speciesId.startsWith("aegislash");

interface Fighter {
  member: PokemonPvPData;
  move: FastMove;
  build: Build;
}

/** Opponents' names, grouped by how the entered IVs differ from the best ones. */
export interface DamageChanges {
  move: string;
  dealsMore: string[];
  dealsLess: string[];
  takesLess: string[];
  takesMore: string[];
}

export function fastMoveDamage(attacker: Fighter, defender: Fighter): number {
  const { member, move, build } = attacker;
  const attack = build.stats.atk * (member.shadow ? SHADOW_ATTACK : 1);
  const defense = defender.build.stats.def * (defender.member.shadow ? SHADOW_DEFENSE : 1);
  const sameType = member.types.includes(move.type) ? SAME_TYPE_BONUS : 1;
  return (
    Math.floor(
      move.power *
        sameType *
        (attack / defense) *
        effectiveness(move.type, defender.member.types) *
        0.5 *
        TRAINER_BATTLE_BONUS,
    ) + 1
  );
}

/** The top-ranked Pokémon of a league, each with its best IVs. */
export function findOpponents(lines: EvolutionLine[], league: League): Fighter[] {
  return lines
    .flatMap((line) => line.members)
    .flatMap((member) => {
      const ranking = member.leagues[league];
      if (ranking.status !== "ranked" || ranking.rank > OPPONENT_COUNT) return [];
      if (!ranking.fastMove || isFormChanger(member)) return [];
      return [{ member, move: ranking.fastMove, rank: ranking.rank }];
    })
    .sort((a, b) => a.rank - b.rank)
    .map(({ member, move }) => ({
      member,
      move,
      build: findBestBuild(member.stats, league, OPPONENT_MAX_LEVEL),
    }));
}

export function compareDamage(
  member: PokemonPvPData,
  move: FastMove,
  build: Build,
  best: Build,
  opponents: Fighter[],
): DamageChanges | undefined {
  if (isFormChanger(member)) return undefined;
  const mine = { member, move, build };
  const ideal = { member, move, build: best };
  const changes: DamageChanges = {
    move: move.name,
    dealsMore: [],
    dealsLess: [],
    takesLess: [],
    takesMore: [],
  };
  for (const opponent of opponents) {
    const { name } = opponent.member;
    const dealt = fastMoveDamage(mine, opponent) - fastMoveDamage(ideal, opponent);
    if (dealt !== 0) (dealt > 0 ? changes.dealsMore : changes.dealsLess).push(name);
    const taken = fastMoveDamage(opponent, mine) - fastMoveDamage(opponent, ideal);
    if (taken !== 0) (taken < 0 ? changes.takesLess : changes.takesMore).push(name);
  }
  return changes;
}

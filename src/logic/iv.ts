import { CP_MULTIPLIERS } from "../config/cp-multipliers.ts";
import type { BaseStats, League } from "../types/pokemon.ts";

export const CP_LIMITS: Record<League, number> = { great: 1500, ultra: 2500, master: Infinity };
export const IV_COMBINATIONS = 16 ** 3;
const MIN_HP = 10;
const MIN_CP = 10;

/** A Pokémon with certain IVs, powered up as far as the league allows. */
export interface Build {
  ivs: BaseStats;
  level: number;
  cp: number;
  /** Actual battle stats at that level, without the Shadow bonus. */
  stats: BaseStats;
  product: number;
}

export interface IvRank {
  build: Build;
  best: Build;
  /** 1 to 4096. Equal stat products share a rank. */
  rank: number;
  /** Stat product as a percentage of the best one. */
  percent: number;
}

export function calculateCp(base: BaseStats, ivs: BaseStats, multiplier: number): number {
  const { atk, def, hp } = base;
  return Math.floor(
    ((atk + ivs.atk) * Math.sqrt(def + ivs.def) * Math.sqrt(hp + ivs.hp) * multiplier ** 2) / 10,
  );
}

export function createBuild(
  base: BaseStats,
  ivs: BaseStats,
  league: League,
  maxLevel: number,
): Build {
  // Binary search for the highest level within the CP limit.
  let low = 0;
  let high = (maxLevel - 1) * 2;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (calculateCp(base, ivs, CP_MULTIPLIERS[middle]!) <= CP_LIMITS[league]) low = middle;
    else high = middle - 1;
  }
  const multiplier = CP_MULTIPLIERS[low]!;
  const stats = {
    atk: (base.atk + ivs.atk) * multiplier,
    def: (base.def + ivs.def) * multiplier,
    hp: Math.max(Math.floor((base.hp + ivs.hp) * multiplier), MIN_HP),
  };
  return {
    ivs,
    level: low / 2 + 1,
    cp: calculateCp(base, ivs, multiplier),
    stats,
    product: stats.atk * stats.def * stats.hp,
  };
}

function* allBuilds(base: BaseStats, league: League, maxLevel: number): Generator<Build> {
  for (let atk = 15; atk >= 0; atk--) {
    for (let def = 15; def >= 0; def--) {
      for (let hp = 15; hp >= 0; hp--) yield createBuild(base, { atk, def, hp }, league, maxLevel);
    }
  }
}

/** The highest stat product. Among equals, the one with higher IVs. */
export function findBestBuild(base: BaseStats, league: League, maxLevel: number): Build {
  let best: Build | undefined;
  for (const build of allBuilds(base, league, maxLevel)) {
    if (!best || build.product > best.product) best = build;
  }
  return best!;
}

/** The lowest level with this CP, or undefined if the IVs cannot have it. */
export function findLevel(base: BaseStats, ivs: BaseStats, cp: number): number | undefined {
  const index = CP_MULTIPLIERS.findIndex(
    (multiplier) => Math.max(calculateCp(base, ivs, multiplier), MIN_CP) === cp,
  );
  return index < 0 ? undefined : index / 2 + 1;
}

interface IvTable {
  best: Build;
  /** Of all combinations, highest first. */
  products: number[];
}

const ivTables = new Map<string, IvTable>();

/** Kept, because a list of Pokémon needs the same table many times. */
function ivTable(base: BaseStats, league: League, maxLevel: number): IvTable {
  const key = [base.atk, base.def, base.hp, league, maxLevel].join();
  let table = ivTables.get(key);
  if (!table) {
    const builds = [...allBuilds(base, league, maxLevel)];
    table = {
      best: builds.reduce((best, build) => (build.product > best.product ? build : best)),
      products: builds.map(({ product }) => product).sort((a, b) => b - a),
    };
    ivTables.set(key, table);
  }
  return table;
}

export function rankIvs(
  base: BaseStats,
  ivs: BaseStats,
  league: League,
  maxLevel: number,
): IvRank {
  const build = createBuild(base, ivs, league, maxLevel);
  const { best: top, products } = ivTable(base, league, maxLevel);
  const best = build.product === top.product ? build : top;
  const rank = products.findIndex((product) => product <= build.product) + 1;
  return { build, best, rank, percent: (build.product / best.product) * 100 };
}

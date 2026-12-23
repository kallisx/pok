export const LEAGUES = ["great", "ultra", "master"] as const;
export type League = (typeof LEAGUES)[number];

/** PvPoke's battle roles, in the order of its role scores. */
export const ROLES = ["lead", "closer", "switch", "charger", "attacker"] as const;
export type Role = (typeof ROLES)[number];

export type Tier = "S" | "A" | "B" | "C" | "D";

export interface FastMove {
  name: string;
  type: string;
  /** Trainer Battle power, which differs from the raid power. */
  power: number;
}

export interface BaseStats {
  atk: number;
  def: number;
  hp: number;
}

/** Only a ranked Pokémon has a rank and tier, so missing data can never show as D. */
export type LeagueRanking =
  | {
      status: "ranked";
      rank: number;
      score: number;
      tier: Tier;
      /** Display names, fast move first. */
      moves: string[];
      /** Subset of `moves` that ordinary TMs cannot teach. */
      exclusiveMoves: string[];
      fastMove?: FastMove;
      roleRanks?: Record<Role, number>;
      needsXL: boolean;
    }
  | { status: "unranked" | "ineligible" | "unreleased" | "missing" };

/** The best raid role of a Pokémon, as an attacker of one type. */
export interface RaidRating {
  type: string;
  /** Position among normal Pokémon of this attack type. */
  rank: number;
  /** Percentage of the best normal attacker of this type. */
  score: number;
  moves: string[];
  exclusiveMoves: string[];
}

export type KeepReason =
  | "legendary"
  | "mythical"
  | "ultra-beast"
  | "region-exclusive"
  | "mega"
  | "future-evolution"
  | "event-evolution"
  | "gym-defender"
  | "little-cup"
  | "hard-to-find";

export interface PokemonMember {
  speciesId: string;
  name: string;
  dex: number;
  stats: BaseStats;
  types: string[];
  evolvesFrom?: string;
  /**
   * Regional form of a regular parent, for example Alolan Marowak from Cubone.
   * That evolution may be limited to events, so there is no evolvesFrom link.
   */
  regionalBranch?: true;
  form?: string;
  shadow: boolean;
  released: boolean;
  secondMoveCost?: number;
  raid?: RaidRating;
  /** Reasons to keep it that the rankings do not show. */
  keep?: KeepReason[];
}

export interface PokemonPvPData extends PokemonMember {
  leagues: Record<League, LeagueRanking>;
}

export interface EvolutionLine {
  /** Lowest National Pokédex number in the line. */
  dex: number;
  /** speciesId of the root member. */
  lineId: string;
  /** In evolution order, each Shadow variant directly after its normal counterpart. */
  members: PokemonPvPData[];
}

// Files in public/data, written by scripts/update-data.ts

export interface RankingEntry {
  id: string;
  score: number;
  /** Move identifiers, fast move first. */
  moves: string[];
  exclusive?: string[];
  /** Rank in each role, in the order of ROLES. */
  roles?: number[];
  xl?: true;
}

export interface RankingsFile {
  moveNames: Record<string, string>;
  fastMoves: Record<string, Pick<FastMove, "type" | "power">>;
  /** Entries are in rank order: index 0 is rank 1. */
  leagues: Record<League, RankingEntry[]>;
  ineligible: Record<League, string[]>;
}

export interface EvolutionLineEntry {
  dex: number;
  lineId: string;
  members: string[];
}

export interface MetadataFile {
  sourceCommit: string;
  sourceDate: string;
}

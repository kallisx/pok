export const LEAGUES = ["great", "ultra", "master"] as const;
export type League = (typeof LEAGUES)[number];

export type Tier = "S" | "A" | "B" | "C" | "D";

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
      needsXL: boolean;
    }
  | { status: "unranked" | "ineligible" | "unreleased" | "missing" };

export interface PokemonMember {
  speciesId: string;
  name: string;
  dex: number;
  evolvesFrom?: string;
  form?: string;
  shadow: boolean;
  released: boolean;
  secondMoveCost?: number;
}

export interface PokemonPvPData extends PokemonMember {
  leagues: Record<League, LeagueRanking>;
}

// Files in public/data, written by scripts/update-data.ts

export interface RankingEntry {
  id: string;
  score: number;
  /** Move identifiers, fast move first. */
  moves: string[];
  exclusive?: string[];
  xl?: true;
}

export interface RankingsFile {
  moveNames: Record<string, string>;
  /** Entries are in rank order: index 0 is rank 1. */
  leagues: Record<League, RankingEntry[]>;
  ineligible: Record<League, string[]>;
}

export interface MetadataFile {
  sourceCommit: string;
  sourceDate: string;
}

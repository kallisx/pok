export const LEAGUES = ["great", "ultra", "master"] as const;
export type League = (typeof LEAGUES)[number];

export type Tier = "S" | "A" | "B" | "C" | "D";

/** Only a ranked Pokémon has a rank and tier, so missing data can never show as D. */
export type LeagueRanking =
  | { status: "ranked"; rank: number; tier: Tier }
  | { status: "unranked" | "ineligible" | "unreleased" | "missing" };

export interface TableRow {
  /** Lowest National Pokédex number in the evolution line. */
  dex: number;
  lineId: string;
  memberNames: string[];
  leagues: Record<League, LeagueRanking>;
}

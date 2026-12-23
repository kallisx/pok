// The parts of PvPoke's source files that this project reads.

export interface SourcePokemon {
  dex: number;
  speciesId: string;
  speciesName: string;
  baseStats: { atk: number; def: number; hp: number };
  types: string[];
  fastMoves: string[];
  chargedMoves: string[];
  eliteMoves?: string[];
  legacyMoves?: string[];
  tags?: string[];
  defaultIVs?: Record<string, number[]>;
  thirdMoveCost?: number | false;
  released: boolean;
  family?: { id: string; parent?: string };
}

export interface GameMaster {
  pokemon: SourcePokemon[];
  moves: { moveId: string; name: string; type: string; power: number; energyGain: number }[];
  greatLeagueIneligible: string[];
  rankingScenarios?: { slug: string }[];
}

export interface SourceRanking {
  speciesId: string;
  score: number;
  /** Role scores in the order of rankingScenarios, then consistency. */
  scores?: number[];
  moveset: string[];
}

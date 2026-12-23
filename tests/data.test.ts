import { describe, expect, it } from "vitest";
import { buildPokemon, buildRankings } from "../scripts/process-rankings.ts";
import type { GameMaster, SourcePokemon, SourceRanking } from "../scripts/pvpoke-types.ts";
import { validateAgainstPrevious, validateSource } from "../scripts/validate-data.ts";
import { combineData } from "../src/data/rankings.ts";
import type { League, RankingsFile } from "../src/types/pokemon.ts";

function source(dex: number, speciesId: string, extra: Partial<SourcePokemon> = {}): SourcePokemon {
  return {
    dex,
    speciesId,
    speciesName: speciesId,
    baseStats: { atk: 100, def: 100, hp: 100 },
    types: ["water"],
    fastMoves: ["MUD_SHOT"],
    chargedMoves: ["EARTHQUAKE", "HYDRO_CANNON"],
    released: true,
    ...extra,
  };
}

const gameMaster: GameMaster = {
  pokemon: [
    source(260, "swampert", {
      eliteMoves: ["HYDRO_CANNON"],
      family: { id: "FAMILY_MUDKIP", parent: "marshtomp" },
      defaultIVs: { cp1500: [18.5, 6, 15, 12], cp2500: [40.5, 4, 15, 14] },
      thirdMoveCost: 10000,
    }),
    source(260, "swampert_mega", { tags: ["mega"] }),
    source(150, "mewtwo"),
    source(105, "marowak_alolan_shadow", {
      speciesName: "Marowak (Alolan) (Shadow)",
      tags: ["alolan", "shadow"],
    }),
    source(4, "charmander"),
    source(999, "future", { released: false }),
    source(317, "swalotm", { tags: ["duplicate"] }),
  ],
  moves: [
    { moveId: "MUD_SHOT", name: "Mud Shot", type: "ground", power: 3, energyGain: 9 },
    { moveId: "EARTHQUAKE", name: "Earthquake", type: "ground", power: 3, energyGain: 0 },
    { moveId: "HYDRO_CANNON", name: "Hydro Cannon", type: "ground", power: 3, energyGain: 0 },
    { moveId: "RETURN", name: "Return", type: "ground", power: 3, energyGain: 0 },
    { moveId: "SPLASH", name: "Splash", type: "ground", power: 3, energyGain: 0 },
  ],
  greatLeagueIneligible: ["mewtwo", "zacian"],
};

const swampert: SourceRanking = {
  speciesId: "swampert",
  score: 89.2,
  moveset: ["MUD_SHOT", "HYDRO_CANNON", "EARTHQUAKE"],
};
const marowak: SourceRanking = {
  speciesId: "marowak_alolan_shadow",
  score: 80,
  moveset: ["MUD_SHOT", "RETURN", "none"],
};

const rankings: Record<League, SourceRanking[]> = {
  great: [swampert, marowak],
  ultra: [swampert],
  master: [{ speciesId: "mewtwo", score: 90, moveset: ["MUD_SHOT", "EARTHQUAKE"] }],
};

describe("importing PvPoke data", () => {
  const pokemon = buildPokemon(gameMaster);
  const file = buildRankings(gameMaster, rankings);
  const combined = new Map(combineData(pokemon, file).map((entry) => [entry.speciesId, entry]));
  const leaguesOf = (id: string) => combined.get(id)!.leagues;

  it("excludes Megas and duplicates, and sorts by Pokédex number", () => {
    expect(pokemon.map((entry) => entry.speciesId)).toEqual([
      "charmander",
      "marowak_alolan_shadow",
      "mewtwo",
      "swampert",
      "future",
    ]);
  });

  it("keeps form, Shadow, parent, and second move cost", () => {
    expect(combined.get("marowak_alolan_shadow")).toMatchObject({ form: "Alolan", shadow: true });
    expect(combined.get("swampert")).toMatchObject({
      evolvesFrom: "marshtomp",
      shadow: false,
      secondMoveCost: 10000,
    });
  });

  it("takes rank from list position and marks exclusive moves and XL Candy", () => {
    expect(leaguesOf("swampert").great).toEqual({
      status: "ranked",
      rank: 1,
      score: 89.2,
      tier: "S",
      moves: ["Mud Shot", "Hydro Cannon", "Earthquake"],
      fastMove: { name: "Mud Shot", type: "ground", power: 3 },
      exclusiveMoves: ["Hydro Cannon"],
      needsXL: false,
    });
    expect(leaguesOf("swampert").ultra).toMatchObject({ needsXL: true });
  });

  it("treats Return as exclusive and drops the empty move", () => {
    expect(leaguesOf("marowak_alolan_shadow").great).toMatchObject({
      rank: 2,
      moves: ["Mud Shot", "Return"],
      fastMove: { name: "Mud Shot", type: "ground", power: 3 },
      exclusiveMoves: ["Return"],
    });
  });

  it("distinguishes every unranked status", () => {
    expect(leaguesOf("charmander").great).toEqual({ status: "unranked" });
    expect(leaguesOf("mewtwo").great).toEqual({ status: "ineligible" });
    expect(leaguesOf("mewtwo").ultra).toEqual({ status: "unranked" });
    expect(leaguesOf("future").great).toEqual({ status: "unreleased" });

    const { ultra, master } = file.leagues;
    const incomplete = { ...file, leagues: { ultra, master } } as unknown as RankingsFile;
    expect(combineData(pokemon, incomplete)[0]!.leagues.great).toEqual({ status: "missing" });
  });
});

describe("validation", () => {
  const validateGreat = (great: SourceRanking[]) =>
    validateSource(gameMaster, { ...rankings, great });

  it("accepts good data", () => {
    expect(validateSource(gameMaster, rankings)).toEqual([]);
  });

  it.each<[string, SourceRanking[], string]>([
    ["empty league", [], "no rankings"],
    ["unknown Pokémon", [{ ...swampert, speciesId: "nobody" }], "missing from the game master"],
    ["excluded Pokémon", [{ ...swampert, speciesId: "swampert_mega" }], "missing from the game master"],
    ["unreleased Pokémon", [{ ...swampert, speciesId: "future" }], "unreleased"],
    ["duplicate", [swampert, swampert], "duplicate swampert"],
    ["wrong order", [marowak, swampert], "out of order"],
    ["bad score", [{ ...swampert, score: 101 }], "invalid score"],
    ["unknown move", [{ ...swampert, moveset: ["NOPE"] }], "unknown move NOPE"],
  ])("rejects %s", (_name, great, message) => {
    expect(validateGreat(great).join()).toContain(message);
  });

  it("rejects an unexpected game master structure", () => {
    expect(validateSource({} as GameMaster, rankings)).toHaveLength(1);
  });

  it("rejects a drop of more than 10% in ranked Pokémon", () => {
    const withCount = (count: number): RankingsFile => ({
      moveNames: {},
      fastMoves: {},
      ineligible: { great: [], ultra: [], master: [] },
      leagues: {
        great: Array.from({ length: count }, (_, i) => ({ id: String(i), score: 50, moves: [] })),
        ultra: [],
        master: [],
      },
    });
    expect(validateAgainstPrevious(withCount(90), withCount(100))).toEqual([]);
    expect(validateAgainstPrevious(withCount(89), withCount(100))).toHaveLength(1);
  });
});

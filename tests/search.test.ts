import { describe, expect, it } from "vitest";
import { adviseOn, findAdvice } from "../src/logic/advice.ts";
import { selectLines, type ViewOptions } from "../src/logic/filters.ts";
import { DEFAULT_SETTINGS } from "../src/logic/settings.ts";
import { tierForRank } from "../src/logic/tiers.ts";
import {
  LEAGUES,
  type EvolutionLine,
  type LeagueRanking,
  type PokemonPvPData,
} from "../src/types/pokemon.ts";

type Ranks = [great?: number, ultra?: number, master?: number];

function pokemon(dex: number, name: string, ranks: Ranks, evolvesFrom?: string): PokemonPvPData {
  const leagues = LEAGUES.map((league, index): [string, LeagueRanking] => {
    const rank = ranks[index];
    if (rank === undefined) return [league, { status: "unranked" }];
    return [
      league,
      {
        status: "ranked",
        rank,
        score: 80,
        tier: tierForRank(league, rank),
        moves: ["Move"],
        exclusiveMoves: [],
        needsXL: false,
      },
    ];
  });
  return {
    speciesId: name,
    name,
    dex,
    stats: { atk: 100, def: 100, hp: 100 },
    types: ["normal"],
    shadow: name.includes("(Shadow)"),
    released: true,
    ...(evolvesFrom && { evolvesFrom }),
    leagues: Object.fromEntries(leagues) as PokemonPvPData["leagues"],
  };
}

const line = (...members: PokemonPvPData[]): EvolutionLine => ({
  dex: Math.min(...members.map((member) => member.dex)),
  lineId: members[0]!.speciesId,
  members,
});

const meowth = line(pokemon(52, "Meowth", [900]), pokemon(53, "Persian", [400], "Meowth"));
const galarianMeowth = line(
  pokemon(52, "Meowth (Galarian)", []),
  pokemon(863, "Perrserker", [90, 200], "Meowth (Galarian)"),
);
const farfetchd = line(pokemon(83, "Farfetch'd", []));
const mudkip = line(
  pokemon(258, "Mudkip", []),
  pokemon(258, "Mudkip (Shadow)", []),
  pokemon(259, "Marshtomp", [20], "Mudkip"),
  pokemon(259, "Marshtomp (Shadow)", [500], "Mudkip (Shadow)"),
  pokemon(260, "Swampert", [72, 49, 91], "Marshtomp"),
  pokemon(260, "Swampert (Shadow)", [10, 108], "Marshtomp (Shadow)"),
);
const flabebe = line(pokemon(669, "Flabébé", []));
const lines = [meowth, galarianMeowth, farfetchd, mudkip, flabebe];

const defaults: ViewOptions = {
  query: "",
  show: "all",
  league: "any",
  minTier: "any",
  includeShadow: false,
  sort: "dex",
  settings: DEFAULT_SETTINGS,
};
const select = (options: Partial<ViewOptions>) =>
  selectLines(lines, { ...defaults, ...options }).map((entry) => entry.lineId);

describe("search", () => {
  it.each([
    ["", ["Meowth", "Meowth (Galarian)", "Farfetch'd", "Mudkip", "Flabébé"]],
    ["MUD", ["Mudkip"]],
    ["swampert", ["Mudkip"]],
    ["shadow swampert", ["Mudkip"]],
    ["galarian meowth", ["Meowth (Galarian)"]],
    ["farfetchd", ["Farfetch'd"]],
    ["flabebe", ["Flabébé"]],
    ["#052", ["Meowth", "Meowth (Galarian)"]],
    ["260", ["Mudkip"]],
    ["26", []],
    ["nothing", []],
  ])("%j finds the right lines", (query, expected) => {
    expect(select({ query })).toEqual(expected);
  });
});

describe("filters and sorting", () => {
  it("applies the minimum tier to any league or only the selected one", () => {
    expect(select({ minTier: "B" })).toEqual(["Meowth (Galarian)", "Mudkip"]);
    expect(select({ minTier: "B", league: "ultra" })).toEqual(["Mudkip"]);
    expect(select({ minTier: "S", league: "ultra" })).toEqual([]);
  });

  it("counts Shadow variants only when they are included", () => {
    const shadowLine = line(pokemon(1, "A", [200]), pokemon(1, "A (Shadow)", [5]));
    const options = { ...defaults, minTier: "S" as const };
    expect(selectLines([shadowLine], options)).toHaveLength(0);
    expect(selectLines([shadowLine], { ...options, includeShadow: true })).toHaveLength(1);
  });

  it("sorts by rank, with unranked lines last in Pokédex order", () => {
    expect(select({ sort: "great" })).toEqual([
      "Mudkip",
      "Meowth (Galarian)",
      "Meowth",
      "Farfetch'd",
      "Flabébé",
    ]);
  });

  it("does not reorder the source list", () => {
    select({ sort: "great" });
    expect(lines[0]).toBe(meowth);
  });
});

describe("direct answers", () => {
  const targets = (query: string, includeShadow = false) =>
    findAdvice(lines, query, includeShadow).map(({ member, recommendations }) => [
      member.name,
      recommendations.map((entry) => [
        entry.target.name,
        entry.results.map((result) => result.league).join(),
      ]),
    ]);

  it("recommends the best reachable Pokémon per league", () => {
    expect(targets("mudkip")).toEqual([
      ["Mudkip", [["Marshtomp", "great"], ["Swampert", "ultra,master"]]],
    ]);
  });

  it("never recommends an earlier stage", () => {
    expect(targets("swampert")).toEqual([["Swampert", [["Swampert", "great,ultra,master"]]]]);
    expect(adviseOn(mudkip, mudkip.members[4]!).canEvolve).toBe(false);
  });

  it("keeps normal and Shadow Pokémon apart", () => {
    expect(targets("shadow mudkip")).toEqual([
      ["Mudkip (Shadow)", [["Swampert (Shadow)", "great,ultra"]]],
    ]);
    expect(targets("mudkip", true).map(([name]) => name)).toEqual(["Mudkip", "Mudkip (Shadow)"]);
  });

  it("answers for every form of an exact name, and omits D-tier results", () => {
    expect(targets("meowth")).toEqual([
      ["Meowth", []],
      ["Meowth (Galarian)", [["Perrserker", "great,ultra"]]],
    ]);
  });

  it("gives no answer for an empty or vague query", () => {
    expect(targets("")).toEqual([]);
    expect(targets("e")).toEqual([]);
  });
});

describe("raid sorting and filtering", () => {
  const raider = (dex: number, name: string, rank: number) =>
    line({
      ...pokemon(dex, name, []),
      raid: { type: "rock", rank, score: 60, moves: [], exclusiveMoves: [] },
    });
  const family = [farfetchd, raider(1, "Weak", 50), raider(2, "Strong", 1)];
  const names = (options: Partial<ViewOptions>) =>
    selectLines(family, { ...defaults, ...options }).map(({ lineId }) => lineId);

  it("sorts by raid rank with unrated lines last", () => {
    expect(names({ sort: "raid" })).toEqual(["Strong", "Weak", "Farfetch'd"]);
  });

  it("sorts the junk view by the junk itself, not by useful relatives", () => {
    const mixed = line(
      { ...pokemon(3, "Useful", [1]), raid: { type: "rock", rank: 1, score: 100, moves: [], exclusiveMoves: [] } },
      raider(3, "Relative", 90).members[0]!,
    );
    const sorted = selectLines([mixed, ...family], { ...defaults, show: "junk", sort: "raid" });
    expect(sorted.map(({ lineId }) => lineId)).toEqual(["Weak", "Useful", "Farfetch'd"]);
  });

  it("applies the minimum tier to raids", () => {
    expect(names({ league: "raid", minTier: "C" })).toEqual(["Strong"]);
  });
});

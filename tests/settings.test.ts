import { describe, expect, it } from "vitest";
import { adviseOn } from "../src/logic/advice.ts";
import { selectLines, type ViewOptions } from "../src/logic/filters.ts";
import { isJunk, junkSearchText } from "../src/logic/junk.ts";
import { DEFAULT_SETTINGS, junkRules, parseSettings, type Settings } from "../src/logic/settings.ts";
import type { EvolutionLine, LeagueRanking, PokemonPvPData, Tier } from "../src/types/pokemon.ts";

const ranked = (tier: Tier): LeagueRanking => ({
  status: "ranked", rank: 1, score: 80, tier, moves: [], exclusiveMoves: [], needsXL: false,
});

function single(id: string, dex: number, extra: Partial<PokemonPvPData>): EvolutionLine {
  const member: PokemonPvPData = {
    speciesId: id, name: id, dex, shadow: false, released: true,
    stats: { atk: 100, def: 100, hp: 100 },
    types: ["normal"],
    leagues: { great: ranked("D"), ultra: ranked("D"), master: ranked("D") },
    ...extra,
  };
  return { dex, lineId: id, members: [member] };
}

const masterOnly = single("master", 1, {
  leagues: { great: ranked("D"), ultra: ranked("D"), master: ranked("A") },
});
const littleOnly = single("little", 2, { keep: ["little-cup"] });
const raidOnly = single("raid", 3, {
  raid: { type: "rock", rank: 1, score: 100, moves: [], exclusiveMoves: [] },
});
const legendary = single("legendary", 4, { keep: ["little-cup", "legendary"] });
const all = [masterOnly, littleOnly, raidOnly, legendary];

const junkWith = (changes: Partial<Settings>) =>
  all
    .filter((line) => isJunk(line, line.members[0]!, junkRules({ ...DEFAULT_SETTINGS, ...changes })))
    .map(({ lineId }) => lineId);

describe("junk protection", () => {
  it("does not change when columns are only hidden", () => {
    expect(junkWith({})).toEqual([]);
    expect(junkWith({ columns: ["great"] })).toEqual([]);
  });

  it("drops for whatever the user does not keep Pokémon for", () => {
    expect(junkWith({ keepFor: ["great", "ultra", "raid", "little"] })).toEqual(["master"]);
    expect(junkWith({ keepFor: ["great", "little"] })).toEqual(["master", "raid"]);
    expect(junkWith({ keepFor: ["raid"] })).toEqual(["master", "little"]);
  });

  it("can leave out Little Cup without losing other reasons to keep", () => {
    expect(junkWith({ keepFor: ["great", "ultra", "master", "raid"] })).toEqual(["little"]);
  });

  it("applies to the search text too", () => {
    const rules = junkRules({ ...DEFAULT_SETTINGS, keepFor: ["great", "ultra", "master", "raid"] });
    expect(junkSearchText(all, rules)).toMatch(/^2&/);
    expect(junkSearchText(all)).toBe("");
  });
});

describe("stored settings", () => {
  it("survive a round trip", () => {
    const settings: Settings = { columns: ["great", "raid"], keepFor: ["ultra", "little"] };
    expect(parseSettings(JSON.stringify(settings))).toEqual(settings);
  });

  it.each([null, "", "{broken", "null", "5", "[]", '{"columns":[]}', '{"columns":["x"]}', '{"keepFor":[]}', '{"keepFor":"raid"}', '{"keepFor":["raid","x"]}'])(
    "fall back to full protection for %s",
    (text) => {
      expect(parseSettings(text)).toEqual(DEFAULT_SETTINGS);
    },
  );

  it.each([
    [{ columns: ["raid"], protectLittleCup: true, hiddenCanBeJunk: false }, ["great", "ultra", "master", "raid", "little"]],
    [{ columns: ["great", "ultra"], protectLittleCup: true, hiddenCanBeJunk: true }, ["great", "ultra", "little"]],
    [{ columns: ["raid"], protectLittleCup: false, hiddenCanBeJunk: true }, ["raid"]],
  ])("carry over the earlier options %j", (old, keepFor) => {
    expect(parseSettings(JSON.stringify(old)).keepFor).toEqual(keepFor);
  });

  it("restore the display order and ignore unknown columns", () => {
    expect(parseSettings('{"columns":["raid","x","great"]}').columns).toEqual(["great", "raid"]);
  });
});

describe("hidden leagues", () => {
  const options: ViewOptions = {
    query: "", show: "all", league: "any", minTier: "B", includeShadow: false, sort: "dex",
    settings: DEFAULT_SETTINGS,
  };
  const select = (columns: Settings["columns"]) =>
    selectLines(all, { ...options, settings: { ...DEFAULT_SETTINGS, columns } }).map(({ lineId }) => lineId);

  it("do not count for the minimum tier", () => {
    expect(select(["great", "ultra", "master", "raid"])).toEqual(["master"]);
    expect(select(["great", "ultra"])).toEqual([]);
  });

  it("make the minimum tier apply to raids when only raids are left", () => {
    expect(select(["raid"])).toEqual(["raid"]);
  });

  it("are left out of the advice", () => {
    const member = masterOnly.members[0]!;
    expect(adviseOn(masterOnly, member).recommendations).toHaveLength(1);
    expect(adviseOn(masterOnly, member, ["great", "ultra"]).recommendations).toEqual([]);
  });
});

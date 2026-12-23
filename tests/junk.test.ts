import { describe, expect, it } from "vitest";
import linesJson from "../public/data/lines.json" with { type: "json" };
import pokemonJson from "../public/data/pokemon.json" with { type: "json" };
import rankingsJson from "../public/data/rankings.json" with { type: "json" };
import { parseRaidMoves, rateRaids, type RaidSourceEntry } from "../scripts/build-raids.ts";
import { validateLittleCup } from "../scripts/validate-data.ts";
import type { SourcePokemon } from "../scripts/pvpoke-types.ts";
import { combineLines } from "../src/data/evolutions.ts";
import { combineData } from "../src/data/rankings.ts";
import { formatRanges, isJunk, junkSearchText } from "../src/logic/junk.ts";
import { compareRaids, findBestRaider, raidTier } from "../src/logic/raids.ts";
import type {
  EvolutionLine,
  LeagueRanking,
  PokemonMember,
  PokemonPvPData,
  RankingsFile,
} from "../src/types/pokemon.ts";

const D_TIER: LeagueRanking = {
  status: "ranked",
  rank: 900,
  score: 50,
  tier: "D",
  moves: [],
  exclusiveMoves: [],
  needsXL: false,
};
const unranked: LeagueRanking = { status: "unranked" };

function member(
  speciesId: string,
  dex: number,
  extra: Partial<PokemonPvPData> = {},
  great: LeagueRanking = D_TIER,
): PokemonPvPData {
  return {
    speciesId,
    name: speciesId,
    dex,
    stats: { atk: 100, def: 100, hp: 100 },
    types: ["normal"],
    shadow: false,
    released: true,
    leagues: { great, ultra: unranked, master: { status: "ineligible" } },
    ...extra,
  };
}
const line = (...members: PokemonPvPData[]): EvolutionLine => ({
  dex: members[0]!.dex,
  lineId: members[0]!.speciesId,
  members,
});

describe("junk rule", () => {
  const raid = { type: "fire", rank: 3, score: 90, moves: [], exclusiveMoves: [] };
  const weakRaid = { ...raid, rank: 60, score: 50 };

  it("does not count a weak raid role as a use", () => {
    const weak = member("a", 1, { raid: weakRaid });
    expect(isJunk(line(weak), weak)).toBe(true);
  });

  it("accepts D-tier, unranked and ineligible, but never missing data", () => {
    const plain = member("a", 1);
    expect(isJunk(line(plain), plain)).toBe(true);
    const unknown = member("a", 1, {}, { status: "missing" });
    expect(isJunk(line(unknown), unknown)).toBe(false);
  });

  it.each<[string, PokemonPvPData]>([
    ["a C-tier evolution", member("b", 2, { evolvesFrom: "a" }, { ...D_TIER, tier: "C" })],
    ["a raid-worthy evolution", member("b", 2, { evolvesFrom: "a", raid })],
    ["an evolution worth keeping", member("b", 2, { evolvesFrom: "a", keep: ["mega"] })],
  ])("keeps a Pokémon with %s", (_name, evolution) => {
    const base = member("a", 1);
    expect(isJunk(line(base, evolution), base)).toBe(false);
  });

  it("does not credit an evolved Pokémon for its earlier stage", () => {
    const evolved = member("b", 2, { evolvesFrom: "a" });
    expect(isJunk(line(member("a", 1, { raid }), evolved), evolved)).toBe(true);
  });
});

describe("search text", () => {
  it("joins consecutive numbers", () => {
    expect(formatRanges([7, 2, 1, 3, 10, 9])).toBe("1-3,7,9-10");
  });

  it("omits numbers shared with a useful form and protects valuable Pokémon", () => {
    const text = junkSearchText([
      line(member("weezing", 110)),
      line(member("weezing_galarian", 110, {}, { ...D_TIER, tier: "B" })),
      line(member("sunflora", 192)),
    ]);
    expect(text).toMatch(/^192&!shiny&/);
    expect(text).toContain("&!favorite&");
  });

  it("is empty when nothing is junk, instead of matching everything", () => {
    expect(junkSearchText([line(member("a", 1, { keep: ["legendary"] }))])).toBe("");
  });
});

describe("raid rating", () => {
  const move = (movementId: string, type: string, power: number, ms: number, energyDelta: number) =>
    ({
      templateId: `V0001_MOVE_${movementId}`,
      data: {
        moveSettings: {
          movementId,
          pokemonType: `POKEMON_TYPE_${type}`,
          power,
          durationMs: ms,
          energyDelta,
          damageWindowStartMs: 500,
        },
      },
    }) satisfies RaidSourceEntry;
  const moves = parseRaidMoves([
    move("EMBER_FAST", "FIRE", 10, 1000, 10),
    move("BLAST", "FIRE", 100, 2500, -50),
    move("SLAM", "NORMAL", 200, 1000, -33),
  ]);
  const attacker = (speciesId: string, atk: number, extra: Partial<SourcePokemon> = {}) =>
    ({
      dex: 1,
      speciesId,
      speciesName: speciesId,
      baseStats: { atk, def: 150, hp: 150 },
      types: ["fire"],
      fastMoves: ["EMBER"],
      chargedMoves: ["BLAST"],
      released: true,
      ...extra,
    }) satisfies SourcePokemon;
  const names = { pokemon: [], greatLeagueIneligible: [], moves: [{ moveId: "BLAST", name: "Blast", type: "fire", power: 100, energyGain: 0 }] };

  it("ranks by strength, with Shadows placed on the normal ranking", () => {
    const ratings = rateRaids(
      [attacker("strong", 250), attacker("strong_shadow", 250, { tags: ["shadow"] }), attacker("weak", 200)],
      names,
      moves,
    );
    expect(ratings.get("strong")).toMatchObject({ type: "fire", rank: 1, score: 100 });
    expect(ratings.get("strong_shadow")).toMatchObject({ rank: 1 });
    expect(ratings.get("strong_shadow")!.score).toBeGreaterThan(100);
    expect(ratings.get("weak")).toMatchObject({ rank: 2, moves: ["EMBER", "Blast"] });
  });

  it("ignores Normal attackers and gives weak ones D", () => {
    const strong = Array.from({ length: 20 }, (_, index) => attacker(`s${index}`, 250 + index));
    const ratings = rateRaids(
      [...strong, attacker("poor", 80), attacker("slammer", 250, { chargedMoves: ["SLAM"] })],
      names,
      moves,
    );
    expect(ratings.has("slammer")).toBe(false);
    expect(raidTier(ratings.get("poor")!)).toBe("D");
    expect(raidTier(ratings.get("s19")!)).toBe("S");
  });
});

describe("raid tier", () => {
  const rated = (rank: number, score = 50) => ({ rank, score });

  it("follows the documented limits", () => {
    const cases = [3, 4, 7, 8, 12, 13, 20, 21].map((rank) => rated(rank));
    expect(cases.map(raidTier)).toEqual(["S", "A", "A", "B", "B", "C", "C", "D"]);
    expect(raidTier(rated(21, 75))).toBe("C");
  });

  it("prefers a better tier over a better rank", () => {
    expect(compareRaids(rated(40, 80), rated(25, 60))).toBeLessThan(0);
  });

  it("finds the best raider and respects the Shadow setting", () => {
    const raid = (rank: number) => ({ type: "fire", rank, score: 90, moves: [], exclusiveMoves: [] });
    const family = line(
      member("a", 1, { raid: raid(30) }),
      member("b", 2, { raid: raid(9) }),
      member("b_shadow", 2, { raid: raid(2), shadow: true }),
    );
    expect(findBestRaider(family, false)?.member.speciesId).toBe("b");
    expect(findBestRaider(family, true)?.member.speciesId).toBe("b_shadow");
    expect(findBestRaider(line(member("c", 3)), true)).toBeUndefined();
  });
});

describe("Little Cup check", () => {
  const gameMaster = {
    pokemon: [{ speciesId: "a" } as SourcePokemon],
    greatLeagueIneligible: [],
    moves: [],
  };
  const entry = (speciesId: string) => ({ speciesId, score: 90, moveset: [] });

  it("rejects short rankings and unknown Pokémon", () => {
    expect(validateLittleCup(gameMaster, [entry("a")], 1)).toEqual([]);
    expect(validateLittleCup(gameMaster, [entry("a")], 2)).toHaveLength(1);
    expect(validateLittleCup(gameMaster, [entry("zzz")], 1)).toEqual(["little cup: unknown zzz"]);
  });
});

// Guards the published data: a bad update must not call a valued Pokémon junk.
describe("generated data", () => {
  const lines = combineLines(
    linesJson,
    combineData(pokemonJson as PokemonMember[], rankingsJson as unknown as RankingsFile),
  );
  const check = (id: string) => {
    const found = lines.find((entry) => entry.members.some((one) => one.speciesId === id))!;
    return isJunk(found, found.members.find((one) => one.speciesId === id)!);
  };

  it.each([
    "machop", "gastly", "sneasel", "magnemite", "elekid", "togepi", "drilbur", "budew",
    "swinub", "litwick", "beldum", "rhyhorn", "magikarp", "larvitar", "gible", "dratini",
    "happiny", "blissey", "slakoth", "mudkip", "koffing", "eevee", "mewtwo", "mew", "unown",
    "binacle", "ducklett", "zigzagoon_galarian", "purrloin", "growlithe_hisuian",
  ])("%s is not junk", (id) => {
    expect(check(id)).toBe(false);
  });

  it.each(["sunkern", "luvdisc", "raticate", "arcanine", "barbaracle"])("%s is junk", (id) => {
    expect(check(id)).toBe(true);
  });
});

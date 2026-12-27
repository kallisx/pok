import { describe, expect, it } from "vitest";
import linesJson from "../public/data/lines.json" with { type: "json" };
import pokemonJson from "../public/data/pokemon.json" with { type: "json" };
import rankingsJson from "../public/data/rankings.json" with { type: "json" };
import { combineLines } from "../src/data/evolutions.ts";
import { combineData } from "../src/data/rankings.ts";
import {
  EMPTY_COLLECTION, parseCollection, planCollection, type Plan, type SavedPokemon,
} from "../src/logic/collection.ts";
import { createBuild, findLevel, rankIvs } from "../src/logic/iv.ts";
import { isJunk } from "../src/logic/junk.ts";
import { DEFAULT_SETTINGS, junkRules, type Settings } from "../src/logic/settings.ts";
import type {
  EvolutionLine, League, LeagueRanking, PokemonMember, PokemonPvPData, RankingsFile, Tier,
} from "../src/types/pokemon.ts";

const ranked = (tier: Tier, rank = 1): LeagueRanking => ({
  status: "ranked", rank, score: 80, tier, moves: [], exclusiveMoves: [], needsXL: false,
});
const tiers = (great: Tier, ultra: Tier, master: Tier) => ({
  great: ranked(great), ultra: ranked(ultra), master: ranked(master),
});

// Swampert's stats, so that every league limit can be reached.
function member(speciesId: string, extra: Partial<PokemonPvPData> = {}): PokemonPvPData {
  return {
    speciesId, name: speciesId, dex: 1, shadow: false, released: true,
    stats: { atk: 208, def: 175, hp: 225 }, types: ["water"], leagues: tiers("D", "D", "D"), ...extra,
  };
}
const line = (...members: PokemonPvPData[]): EvolutionLine => ({ dex: 1, lineId: members[0]!.speciesId, members });
const own = (speciesId: string, ivs: string, cp?: number): SavedPokemon => {
  const [atk, def, hp] = ivs.split("/").map(Number) as [number, number, number];
  return { speciesId, ivs: { atk, def, hp }, ...(cp ? { cp } : {}) };
};

const GREAT_ULTRA: Settings = { ...DEFAULT_SETTINGS, columns: ["great", "ultra"] };

function plan(one: EvolutionLine, pokemon: SavedPokemon[], settings = GREAT_ULTRA, maxLevel = 50) {
  return planCollection([one], { maxLevel, pokemon }, settings).flatMap(({ plans }) => plans);
}
const ivsOf = ({ saved: { ivs } }: Plan) => Object.values(ivs).join("/");
const outcome = (plans: Plan[]) =>
  Object.fromEntries(
    plans.map((one) => {
      const { verdict } = one;
      if (verdict.kind === "use") {
        const { league, target } = verdict.prospect;
        return [ivsOf(one), `${verdict.weak ? "weak " : ""}${verdict.action} ${target.speciesId} ${league}`];
      }
      if (verdict.kind === "keep") return [ivsOf(one), `keep ${verdict.uses.join()}`];
      return [ivsOf(one), verdict.kind];
    }),
  );

describe("comparing several of the same Pokémon", () => {
  const good = line(member("base"), member("final", { evolvesFrom: "base", leagues: tiers("A", "A", "D") }));

  it("gives each league its own Pokémon and marks the rest as extra", () => {
    const result = outcome(plan(good, [own("base", "15/0/0"), own("base", "0/15/15"), own("base", "1/14/15"), own("base", "10/10/10")]));
    expect(Object.values(result).sort()).toEqual([
      "evolve final great", "evolve final ultra", "extra", "extra",
    ]);
    expect(result["15/0/0"]).toBe("extra");
  });

  it("finds the best division of all, not just the best pick for the first league", () => {
    const pokemon = [own("base", "0/15/15"), own("base", "1/14/15"), own("base", "3/15/13"), own("base", "0/12/14")];
    const { stats } = good.members[1]!;
    const percent = (one: SavedPokemon, league: League) => rankIvs(stats, one.ivs, league, 50).percent;
    const totals = pokemon.flatMap((a) =>
      pokemon.filter((b) => b !== a).map((b) => percent(a, "great") + percent(b, "ultra")),
    );
    const total = plan(good, pokemon)
      .flatMap(({ verdict }) => (verdict.kind === "use" ? verdict.prospect.iv.percent : []))
      .reduce((a, b) => a + b);
    expect(total).toBeCloseTo(Math.max(...totals));
  });

  it("uses a single Pokémon in the league with the better tier", () => {
    const uneven = line(member("one", { leagues: tiers("C", "S", "D") }));
    expect(outcome(plan(uneven, [own("one", "0/15/15")]))).toEqual({ "0/15/15": "power-up one ultra" });
  });

  it("keeps a weak one only where there is nothing better", () => {
    const single = line(member("one", { leagues: tiers("A", "D", "D") }));
    expect(outcome(plan(single, [own("one", "15/0/0")]))).toEqual({ "15/0/0": "weak power-up one great" });
    expect(outcome(plan(single, [own("one", "15/0/0"), own("one", "0/15/15")]))["15/0/0"]).toBe("extra");
  });

  it("does not suggest evolving when the earlier stage is the better one", () => {
    const early = line(
      member("early", { leagues: tiers("S", "D", "D") }),
      member("late", { evolvesFrom: "early", leagues: tiers("C", "D", "D") }),
    );
    expect(outcome(plan(early, [own("early", "0/15/15")]))).toEqual({ "0/15/15": "power-up early great" });
  });

  it("treats branches as separate uses, so an evolved one is not extra", () => {
    const branched = line(
      member("root"),
      member("a", { evolvesFrom: "root", leagues: tiers("S", "D", "D") }),
      member("b", { evolvesFrom: "root", leagues: tiers("B", "D", "D") }),
    );
    expect(outcome(plan(branched, [own("root", "0/15/15"), own("b", "1/15/15")]))).toEqual({
      "0/15/15": "evolve a great", "1/15/15": "power-up b great",
    });
  });

  it("keeps Shadow Pokémon in their own group", () => {
    const both = line(
      member("one", { leagues: tiers("A", "D", "D") }),
      member("one_shadow", { shadow: true, leagues: tiers("A", "D", "D") }),
    );
    const groups = planCollection([both], { maxLevel: 50, pokemon: [own("one", "0/15/15"), own("one_shadow", "0/15/15")] }, GREAT_ULTRA);
    expect(groups.map(({ shadow, plans }) => [shadow, plans[0]!.verdict.kind])).toEqual([[false, "use"], [true, "use"]]);
  });
});

describe("the entered CP", () => {
  const single = line(member("one", { leagues: tiers("A", "D", "D") }));
  const { stats } = single.members[0]!;
  const ivs = { atk: 0, def: 15, hp: 15 };

  it("gives the level, and rejects a CP that the IVs cannot have", () => {
    const { level, cp } = createBuild(stats, ivs, "great", 50);
    expect(findLevel(stats, ivs, cp)).toBe(level);
    expect(findLevel(stats, ivs, cp + 1)).toBeUndefined();
    // The game never shows a CP below 10.
    expect(findLevel({ atk: 50, def: 50, hp: 50 }, { atk: 0, def: 0, hp: 0 }, 10)).toBe(1);
  });

  it("shows when one is ready, and rules out one that is too strong", () => {
    const { cp } = createBuild(stats, ivs, "great", 50);
    expect(outcome(plan(single, [own("one", "0/15/15", cp)]))).toEqual({ "0/15/15": "ready one great" });
    const ultraCp = createBuild(stats, ivs, "ultra", 50).cp;
    const [strong] = plan(single, [own("one", "0/15/15", ultraCp)]);
    expect(strong!.verdict.kind).toBe("extra");
    expect(strong!.prospects[0]!.tooStrong).toBe(true);
  });
});

describe("protection against a wrong transfer", () => {
  const raid = { type: "water", rank: 1, score: 100, moves: [], exclusiveMoves: [] };
  const both = [own("one", "0/15/15"), own("one", "15/15/15"), own("one", "15/1/1")];

  it("keeps the best spare for hidden leagues and raids", () => {
    const strong = line(member("one", { leagues: tiers("A", "D", "A"), raid }));
    expect(outcome(plan(strong, both))).toEqual({
      "0/15/15": "power-up one great", "15/15/15": "keep master,raid", "15/1/1": "extra",
    });
  });

  it("lets the user turn that off with the junk list setting", () => {
    const strong = line(member("one", { leagues: tiers("A", "D", "A"), raid }));
    const plans = plan(strong, both, { ...GREAT_ULTRA, keepFor: ["great", "ultra", "little"] });
    expect(outcome(plans)["15/15/15"]).toBe("extra");
  });

  it("gives no league to a Pokémon when the user keeps them only for raids", () => {
    const strong = line(member("one", { leagues: tiers("A", "D", "A"), raid }));
    const kinds = plan(strong, both, { ...DEFAULT_SETTINGS, keepFor: ["raid"] }).map(({ verdict }) => verdict.kind);
    expect(kinds).toEqual(["keep", "extra", "extra"]);
  });

  it("leaves rare ones to the user, but one Mega candidate is enough", () => {
    const kinds = (keep: PokemonPvPData["keep"]) =>
      plan(line(member("one", { leagues: tiers("A", "D", "D"), ...(keep ? { keep } : {}) })), both)
        .map(({ verdict }) => verdict.kind);
    expect(kinds(["legendary"])).toEqual(["use", "check", "check"]);
    expect(kinds(["mega"])).toEqual(["use", "extra", "extra"]);
    expect(plan(line(member("one", { keep: ["mega"] })), both).map(({ verdict }) => verdict.kind)).toEqual(["check", "check", "check"]);
  });

  it("does not call a Pokémon extra when rankings are missing", () => {
    const unknown = line(member("one", { leagues: { ...tiers("D", "D", "D"), ultra: { status: "missing" } } }));
    expect(plan(unknown, [own("one", "1/1/1")])[0]!.verdict.kind).toBe("check");
  });
});

describe("the saved list", () => {
  it("survives a round trip", () => {
    const collection = { maxLevel: 40, pokemon: [own("one", "0/15/15", 1400), own("two", "1/2/3")] };
    expect(parseCollection(JSON.stringify(collection))).toEqual(collection);
  });

  it("keeps readable entries when others are damaged", () => {
    const text = JSON.stringify({ maxLevel: 99, pokemon: [null, 5, { speciesId: "x" }, own("bad", "0/16/0"), own("one", "0/15/15")] });
    expect(parseCollection(text)).toEqual({ maxLevel: 50, pokemon: [own("one", "0/15/15")] });
    for (const broken of [null, "", "{", "3", "[]"]) expect(parseCollection(broken)).toEqual(EMPTY_COLLECTION);
  });
});

describe("real data", () => {
  const lines = combineLines(
    linesJson,
    combineData(pokemonJson as PokemonMember[], rankingsJson as unknown as RankingsFile),
  );

  // The same species must not be protected in one place and called useless in the other.
  it.each<[string, Settings, number]>([
    ["everything shown", DEFAULT_SETTINGS, 50],
    ["Great and Ultra only", GREAT_ULTRA, 50],
    ["no XL Candy", DEFAULT_SETTINGS, 40],
    ["Great and Ultra only, for both", { ...GREAT_ULTRA, keepFor: ["great", "ultra"] }, 50],
    ["raids only, with all columns", { ...DEFAULT_SETTINGS, keepFor: ["raid"] }, 50],
  ])("agrees with the junk list about the only one of its kind: %s", (_, settings, cap) => {
    const wrong = lines.flatMap((one) =>
      one.members
        .filter(({ released }) => released)
        .filter((candidate) => {
          const [result] = plan(one, [own(candidate.speciesId, "15/0/0")], settings, cap);
          return (result!.verdict.kind === "extra") !== isJunk(one, candidate, junkRules(settings));
        })
        .map(({ speciesId }) => speciesId),
    );
    expect(wrong).toEqual([]);
  }, 30_000);
});

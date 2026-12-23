import { describe, expect, it } from "vitest";
import linesJson from "../public/data/lines.json" with { type: "json" };
import pokemonJson from "../public/data/pokemon.json" with { type: "json" };
import rankingsJson from "../public/data/rankings.json" with { type: "json" };
import { combineLines } from "../src/data/evolutions.ts";
import { combineData } from "../src/data/rankings.ts";
import { evaluateIvs, findBestUse, findCandidates, verdictFor } from "../src/logic/iv-evaluation.ts";
import { createBuild, findBestBuild, rankIvs } from "../src/logic/iv.ts";
import { compareDamage, fastMoveDamage, findOpponents } from "../src/logic/matchups.ts";
import { effectiveness } from "../src/logic/type-chart.ts";
import type { League, PokemonMember, RankingsFile } from "../src/types/pokemon.ts";

const lines = combineLines(
  linesJson,
  combineData(pokemonJson as PokemonMember[], rankingsJson as unknown as RankingsFile),
);
const find = (id: string) =>
  lines.flatMap((line) => line.members.map((member) => ({ line, member })))
    .find(({ member }) => member.speciesId === id)!;

describe("IV ranking", () => {
  // Best IVs, level and CP as published by Dittobase on 22 December 2026.
  it.each<[string, League, string, number, number]>([
    ["arcanine", "great", "0/14/15", 18.5, 1498],
    ["arcanine", "ultra", "0/15/15", 31.5, 2497],
    ["arcanine", "master", "15/15/15", 50, 3425],
    ["arcanine_hisuian", "great", "0/14/10", 18, 1498],
    ["arcanine_hisuian", "ultra", "0/10/15", 30, 2497],
    ["arcanine_hisuian", "master", "15/15/15", 50, 3556],
    ["growlithe", "great", "15/15/15", 50, 1405],
  ])("finds the best %s for %s League", (id, league, ivs, level, cp) => {
    const best = findBestBuild(find(id).member.stats, league, 50);
    expect(Object.values(best.ivs).join("/")).toBe(ivs);
    expect(best).toMatchObject({ level, cp });
  });

  it("gives the best IVs rank 1 and the worst Master League IVs the lowest stat product", () => {
    const { stats } = find("swampert").member;
    const best = findBestBuild(stats, "great", 50);
    expect(rankIvs(stats, best.ivs, "great", 50)).toMatchObject({ rank: 1, percent: 100 });
    const worst = rankIvs(stats, { atk: 0, def: 0, hp: 0 }, "master", 50);
    // Rounded HP can make 0/0/1 equal to 0/0/0, so the last rank may be shared.
    expect(worst.rank).toBeGreaterThan(4080);
    expect(worst.percent).toBeLessThan(94);
  });

  it("shares a rank between equal stat products", () => {
    // Rounding down HP makes these two identical in battle.
    const { stats } = find("medicham").member;
    const a = rankIvs(stats, { atk: 5, def: 15, hp: 15 }, "great", 50);
    const b = rankIvs(stats, { atk: 5, def: 15, hp: 14 }, "great", 50);
    expect(a.build.product).toBe(b.build.product);
    expect(a.rank).toBe(b.rank);
  });

  it("respects the level cap", () => {
    const { stats } = find("medicham").member;
    const ivs = { atk: 15, def: 15, hp: 15 };
    for (const cap of [40, 50, 51]) {
      expect(createBuild(stats, ivs, "master", cap).level).toBe(cap);
    }
  });

  it("turns percentages into verdicts at the documented limits", () => {
    expect([98, 97.99, 96, 95.99, 94, 93.99].map(verdictFor)).toEqual([
      "Excellent", "Good", "Good", "Fair", "Fair", "Weak",
    ]);
  });
});

describe("evaluation", () => {
  const ivs = { atk: 0, def: 14, hp: 14 };

  it("covers every evolution and recommends the best use", () => {
    const evaluations = evaluateIvs(find("mudkip"), ivs, 50);
    expect(evaluations.map(({ member }) => member.speciesId)).toEqual([
      "mudkip", "marshtomp", "swampert",
    ]);
    expect(findBestUse(evaluations, 50)).toMatchObject({ iv: { rank: expect.any(Number) } });
  });

  it("lets a better tier outweigh slightly lower IVs, but not weak ones", () => {
    const [evaluation] = evaluateIvs(find("swampert"), ivs, 50);
    const use = (great: number, master: number) => {
      const leagues = evaluation!.leagues.map((entry) => ({
        ...entry,
        ranking: { ...entry.ranking, tier: entry.league === "great" ? "A" : "C" } as typeof entry.ranking,
        iv: { ...entry.iv!, percent: entry.league === "great" ? great : entry.league === "master" ? master : 90 },
      }));
      return findBestUse([{ ...evaluation!, leagues }], 50)?.league;
    };
    expect(use(95.7, 100)).toBe("great");
    expect(use(93.9, 100)).toBe("master");
    expect(use(93, 91)).toBe("great");
  });

  it("recommends nothing when every league is D or unranked", () => {
    expect(findBestUse(evaluateIvs(find("luvdisc"), ivs, 50), 50)).toBeUndefined();
  });

  it("does not recommend Master League without XL Candy", () => {
    const perfect = { atk: 15, def: 15, hp: 15 };
    expect(findBestUse(evaluateIvs(find("kyogre"), perfect, 50), 50)?.league).toBe("master");
    expect(findBestUse(evaluateIvs(find("kyogre"), perfect, 40), 40)?.league).not.toBe("master");
  });

  it("offers exact names first and nothing for an empty search", () => {
    expect(findCandidates(lines, "  ")).toEqual([]);
    expect(findCandidates(lines, "mew")[0]!.member.speciesId).toBe("mew");
    expect(findCandidates(lines, "mudkip").map(({ member }) => member.speciesId)).toEqual([
      "mudkip", "mudkip_shadow",
    ]);
  });
});

describe("fast move damage", () => {
  it("knows weaknesses, resistances and double resistances", () => {
    expect(effectiveness("electric", ["water", "flying"])).toBeCloseTo(2.56);
    expect(effectiveness("electric", ["water", "ground"])).toBeCloseTo(0.625);
    expect(effectiveness("grass", ["fire"])).toBe(0.625);
  });

  it("uses the Trainer Battle formula, including the Shadow bonus", () => {
    const { member } = find("swampert");
    const move = { name: "Test", type: "normal", power: 10 };
    const build = createBuild(member.stats, { atk: 0, def: 0, hp: 0 }, "great", 50);
    const even = { ...build, stats: { atk: 100, def: 100, hp: 100 } };
    const fighter = { member, move, build: even };
    const shadow = { ...fighter, member: { ...member, shadow: true } };
    expect(fastMoveDamage(fighter, fighter)).toBe(7); // floor(6.5) + 1
    expect(fastMoveDamage(shadow, fighter)).toBe(8); // floor(7.8) + 1
    expect(fastMoveDamage(fighter, shadow)).toBe(8);
  });

  it("finds trade-offs of an attack-heavy build, and none for the best build", () => {
    const { member } = find("swampert");
    const ranking = member.leagues.great;
    if (ranking.status !== "ranked") throw new Error("Swampert should be ranked");
    const opponents = findOpponents(lines, "great");
    expect(opponents.length).toBeGreaterThan(45);
    const best = findBestBuild(member.stats, "great", 50);
    const same = compareDamage(member, ranking.fastMove!, best, best, opponents)!;
    expect([...same.dealsMore, ...same.dealsLess, ...same.takesLess, ...same.takesMore]).toEqual([]);

    const attacker = createBuild(member.stats, { atk: 15, def: 0, hp: 0 }, "great", 50);
    const changes = compareDamage(member, ranking.fastMove!, attacker, best, opponents)!;
    expect(changes.dealsLess).toEqual([]);
    expect(changes.takesLess).toEqual([]);
    expect(changes.dealsMore.length + changes.takesMore.length).toBeGreaterThan(0);
  });
});

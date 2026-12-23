import { describe, expect, it } from "vitest";
import linesJson from "../public/data/lines.json" with { type: "json" };
import pokemonJson from "../public/data/pokemon.json" with { type: "json" };
import rankingsJson from "../public/data/rankings.json" with { type: "json" };
import { buildRankings } from "../scripts/process-rankings.ts";
import type { GameMaster, SourceRanking } from "../scripts/pvpoke-types.ts";
import { validateRoles } from "../scripts/validate-data.ts";
import { combineLines } from "../src/data/evolutions.ts";
import { combineData } from "../src/data/rankings.ts";
import { isJunk } from "../src/logic/junk.ts";
import type { RankedResult } from "../src/logic/line-ranking.ts";
import { bestRoles, findBestSpecialty, findSpecialty } from "../src/logic/roles.ts";
import {
  ROLES,
  type PokemonMember,
  type RankingsFile,
  type Role,
  type Tier,
} from "../src/types/pokemon.ts";

const ranked = (tier: Tier, ranks: Partial<Record<Role, number>>): RankedResult => ({
  status: "ranked",
  rank: 1,
  score: 80,
  tier,
  moves: [],
  exclusiveMoves: [],
  needsXL: false,
  roleRanks: { lead: 900, closer: 900, switch: 900, charger: 900, attacker: 900, ...ranks },
});

describe("best roles", () => {
  it("lists at most two roles of B or better, best first", () => {
    const roles = bestRoles("great", ranked("A", { lead: 120, closer: 30, switch: 5, charger: 151 }));
    expect(roles.map(({ role, tier }) => [role, tier])).toEqual([
      ["switch", "S"],
      ["closer", "A"],
    ]);
    expect(bestRoles("great", ranked("A", { charger: 151 }))).toEqual([]);
  });

  it("uses the stricter Master League cutoffs", () => {
    expect(bestRoles("master", ranked("B", { lead: 51 }))).toEqual([]);
    expect(bestRoles("master", ranked("B", { lead: 50 }))).toHaveLength(1);
  });

  it("calls only D-tier Pokémon with an S or A role specialists", () => {
    expect(findSpecialty("great", ranked("D", { closer: 75 }))).toMatchObject({ role: "closer" });
    expect(findSpecialty("great", ranked("D", { closer: 76 }))).toBeUndefined();
    expect(findSpecialty("great", ranked("C", { closer: 1 }))).toBeUndefined();
  });

  it("copes with rankings without roles", () => {
    const { roleRanks: _, ...plain } = ranked("D", {});
    expect(bestRoles("great", plain)).toEqual([]);
  });
});

describe("role import", () => {
  const entry = (speciesId: string, scores: number[]): SourceRanking => ({
    speciesId, score: 50, scores, moveset: [],
  });
  const gameMaster = {
    pokemon: ["a", "b", "c"].map((speciesId) => ({ speciesId })),
    moves: [],
    greatLeagueIneligible: [],
    rankingScenarios: ["leads", "closers", "switches", "chargers", "attackers"].map((slug) => ({ slug })),
  } as unknown as GameMaster;
  const great = [
    entry("a", [90, 10, 50, 1, 1, 99]),
    entry("b", [80, 20, 50, 2, 1, 99]),
    entry("c", [70, 30, 40, 3, 1, 99]),
  ];
  const source = { great, ultra: [], master: [] };

  it("turns scores into ranks, with ties sharing a rank", () => {
    const file = buildRankings(gameMaster, source);
    expect(file.leagues.great.map(({ roles }) => roles)).toEqual([
      [1, 3, 1, 3, 1],
      [2, 2, 1, 2, 1],
      [3, 1, 3, 1, 1],
    ]);
  });

  it("rejects a changed role order and incomplete scores", () => {
    expect(validateRoles(gameMaster, source)).toEqual([]);
    const reversed = { ...gameMaster, rankingScenarios: gameMaster.rankingScenarios!.toReversed() };
    expect(validateRoles(reversed, source)).toHaveLength(1);
    expect(validateRoles(gameMaster, { ...source, great: [entry("a", [90])] })).toHaveLength(1);
  });
});

describe("generated data", () => {
  const lines = combineLines(
    linesJson,
    combineData(pokemonJson as PokemonMember[], rankingsJson as unknown as RankingsFile),
  );

  it("has every role for every ranked Pokémon", () => {
    for (const { leagues } of lines.flatMap(({ members }) => members)) {
      for (const ranking of Object.values(leagues)) {
        if (ranking.status !== "ranked") continue;
        expect(ROLES.every((role) => Number.isInteger(ranking.roleRanks?.[role]))).toBe(true);
      }
    }
  });

  it("never calls a specialist junk", () => {
    const pairs = lines.flatMap((line) => line.members.map((member) => ({ line, member })));
    const specialists = pairs.filter(({ member }) => findBestSpecialty(member));
    expect(specialists.length).toBeGreaterThan(0);
    expect(specialists.filter(({ line, member }) => isJunk(line, member))).toEqual([]);
  });
});

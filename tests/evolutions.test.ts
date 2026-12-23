import { describe, expect, it } from "vitest";
import linesJson from "../public/data/lines.json" with { type: "json" };
import pokemonJson from "../public/data/pokemon.json" with { type: "json" };
import { buildLines, correctEvolutions } from "../scripts/build-evolutions.ts";
import { validateLines, validateOverrides } from "../scripts/validate-data.ts";
import { combineLines } from "../src/data/evolutions.ts";
import { lineLabel } from "../src/logic/line-label.ts";
import { fallbackRanking, findBestMember } from "../src/logic/line-ranking.ts";
import type {
  EvolutionLine,
  LeagueRanking,
  PokemonMember,
  PokemonPvPData,
} from "../src/types/pokemon.ts";

const unranked: LeagueRanking = { status: "unranked" };

function ranked(rank: number): LeagueRanking {
  return {
    status: "ranked",
    rank,
    score: 80,
    tier: "A",
    moves: [],
    exclusiveMoves: [],
    needsXL: false,
  };
}

const withLeagues = (member: PokemonMember, great: LeagueRanking = unranked): PokemonPvPData => ({
  ...member,
  leagues: { great, ultra: unranked, master: unranked },
});

// The generated files are checked too, so a bad data update fails the tests.
describe("generated evolution lines", () => {
  const pokemon = pokemonJson as PokemonMember[];
  const lines = combineLines(
    linesJson,
    pokemon.map((member) => withLeagues(member)),
  );
  const labelOf = (id: string) =>
    lineLabel(lines.find((line) => line.members.some((member) => member.speciesId === id))!);

  it("lists every released Pokémon exactly once", () => {
    expect(validateLines(pokemon, linesJson)).toEqual([]);
  });

  it.each([
    ["bulbasaur", "Bulbasaur → Ivysaur → Venusaur"],
    ["eevee", "Eevee → Vaporeon / Jolteon / Flareon / Espeon / Umbreon / Leafeon / Glaceon / Sylveon"],
    ["meowth", "Meowth → Persian"],
    ["meowth_alolan", "Meowth (Alolan) → Persian (Alolan)"],
    ["meowth_galarian", "Meowth (Galarian) → Perrserker"],
    ["cubone", "Cubone → Marowak"],
    ["marowak_alolan", "Marowak (Alolan)"],
    ["koffing", "Koffing → Weezing"],
    ["weezing_galarian", "Weezing (Galarian)"],
    ["goomy", "Goomy → Sliggoo → Goodra"],
    ["goodra_hisuian", "Sliggoo (Hisuian) → Goodra (Hisuian)"],
    ["slowpoke", "Slowpoke → Slowbro / Slowking"],
    ["slowpoke_galarian", "Slowpoke (Galarian) → Slowbro (Galarian) / Slowking (Galarian)"],
    ["lapras", "Lapras"],
    ["pikachu", "Pichu → Pikachu → Raichu"],
    ["raticate", "Rattata → Raticate"],
    ["cursola", "Corsola (Galarian) → Cursola"],
    ["zoroark_hisuian", "Zorua (Hisuian) → Zoroark (Hisuian)"],
    ["gastrodon", "Shellos → Gastrodon"],
    ["boltund", "Yamper → Boltund"],
    ["coalossal", "Rolycoly → Carkol → Coalossal"],
    ["vivillon", "Scatterbug → Spewpa → Vivillon"],
    ["solgaleo", "Cosmog → Cosmoem → Solgaleo / Lunala"],
  ])("%s belongs to %s", (id, label) => {
    expect(labelOf(id)).toBe(label);
  });

  it("keeps Shadow variants in the line of their normal counterpart", () => {
    expect(linesJson.find((line) => line.lineId === "lapras")?.members).toEqual([
      "lapras",
      "lapras_shadow",
    ]);
  });

  it("sorts Pikachu under its own number and all lines by number", () => {
    expect(linesJson.find((line) => line.lineId === "pichu")?.dex).toBe(25);
    const numbers = linesJson.map((line) => line.dex);
    expect(numbers).toEqual(numbers.toSorted((a, b) => a - b));
  });
});

describe("evolution overrides", () => {
  const member = (speciesId: string, extra: Partial<PokemonMember> = {}): PokemonMember => ({
    speciesId,
    name: speciesId,
    stats: { atk: 100, def: 100, hp: 100 },
    types: ["normal"],
    dex: 1,
    shadow: speciesId.endsWith("_shadow"),
    released: true,
    ...extra,
  });
  const none = { parents: [], merge: [] };

  it("applies to Shadow variants too", () => {
    const pokemon = [
      member("a"),
      member("a_shadow"),
      member("b", { evolvesFrom: "x" }),
      member("b_shadow", { evolvesFrom: "x_shadow" }),
    ];
    const corrected = correctEvolutions(pokemon, {
      ...none,
      parents: [{ id: "b", parent: "a", reason: "" }],
    });
    expect(corrected.map((entry) => entry.evolvesFrom)).toEqual([
      undefined,
      undefined,
      "a",
      "a_shadow",
    ]);
  });

  it("does not let a Shadow evolve from a normal Pokémon, but keeps it in the line", () => {
    const pokemon = [
      member("baby"),
      member("adult", { evolvesFrom: "baby" }),
      member("adult_shadow", { evolvesFrom: "baby" }),
    ];
    const corrected = correctEvolutions(pokemon, none);
    expect(corrected[2]!.evolvesFrom).toBeUndefined();
    expect(buildLines(corrected, none)).toEqual([
      { dex: 1, lineId: "baby", members: ["baby", "adult", "adult_shadow"] },
    ]);
  });

  it("flags and unlinks only regional forms of a regular parent", () => {
    const corrected = correctEvolutions(
      [
        member("a"),
        member("b", { evolvesFrom: "a", form: "Alolan" }),
        member("c", { evolvesFrom: "b", form: "Alolan" }),
      ],
      none,
    );
    expect(corrected.map((entry) => entry.regionalBranch)).toEqual([undefined, true, undefined]);
    expect(corrected.map((entry) => entry.evolvesFrom)).toEqual([undefined, undefined, "b"]);
  });

  it("omits unreleased Pokémon and reports unknown override ids", () => {
    const pokemon = [member("a"), member("b", { evolvesFrom: "a", released: false })];
    expect(buildLines(correctEvolutions(pokemon, none), none)[0]!.members).toEqual(["a"]);
    expect(
      validateOverrides(pokemon, { ...none, parents: [{ id: "a", parent: "zzz", reason: "" }] }),
    ).toEqual(["override: unknown zzz"]);
  });
});

describe("best member", () => {
  const make = (speciesId: string, great: LeagueRanking, shadow = false) =>
    withLeagues({ speciesId, name: speciesId, dex: 1, stats: { atk: 100, def: 100, hp: 100 }, types: ["normal"], shadow, released: true }, great);
  const line = (...members: PokemonPvPData[]): EvolutionLine => ({ dex: 1, lineId: "x", members });

  const mixed = line(make("low", ranked(90)), make("high", ranked(20)), make("dark", ranked(5), true));

  it("ignores Shadow variants unless they are included", () => {
    expect(findBestMember(mixed, "great", false)?.member.speciesId).toBe("high");
    expect(findBestMember(mixed, "great", true)?.member.speciesId).toBe("dark");
    expect(findBestMember(mixed, "ultra", true)).toBeUndefined();
  });

  it("shows ineligible only when every considered member is ineligible", () => {
    const ineligible: LeagueRanking = { status: "ineligible" };
    const status = (...members: PokemonPvPData[]) =>
      fallbackRanking(line(...members), "great", false).status;
    expect(status(make("a", ineligible), make("a_shadow", ranked(5), true))).toBe("ineligible");
    expect(status(make("a", ineligible), make("b", unranked))).toBe("unranked");
    expect(status(make("a", { status: "missing" }), make("b", unranked))).toBe("missing");
  });
});

import { describe, expect, it } from "vitest";
import { tierForRank } from "../src/logic/tiers.ts";
import type { League, Tier } from "../src/types/pokemon.ts";

const capLeague: [number, Tier][] = [
  [1, "S"], [25, "S"], [26, "A"], [75, "A"], [76, "B"],
  [150, "B"], [151, "C"], [300, "C"], [301, "D"], [1157, "D"],
];
const master: [number, Tier][] = [
  [1, "S"], [10, "S"], [11, "A"], [25, "A"], [26, "B"],
  [50, "B"], [51, "C"], [100, "C"], [101, "D"],
];
const cases: Record<League, [number, Tier][]> = { great: capLeague, ultra: capLeague, master };

describe.each(Object.entries(cases) as [League, [number, Tier][]][])("%s league", (league, ranks) => {
  it.each(ranks)("rank %i is tier %s", (rank, tier) => {
    expect(tierForRank(league, rank)).toBe(tier);
  });
});

it.each([0, -1, 1.5, NaN])("rejects invalid rank %s", (rank) => {
  expect(() => tierForRank("great", rank)).toThrow(RangeError);
});

import { describe, expect, it } from "vitest";
import { parseIvs, stepIv } from "../src/logic/iv-input.ts";

describe("parseIvs", () => {
  it.each(["0 15 15", "0/15/15", "0,15,15", "0, 15, 15", "0.15.15", "0-15-15", " 0  15 15 ", "0;15|15", "01515"])(
    "reads %j",
    (text) => expect(parseIvs(text)).toEqual({ atk: 0, def: 15, hp: 15 }),
  );

  it("reads digits without separators only when one reading is possible", () => {
    expect(parseIvs("151515")).toEqual({ atk: 15, def: 15, hp: 15 });
    expect(parseIvs("739")).toEqual({ atk: 7, def: 3, hp: 9 });
    expect(parseIvs("11515")).toContain("1/15/15 or 11/5/15");
    expect(parseIvs("999999")).toContain("from 0 to 15");
  });

  it.each(["", "0", "15 15", "0 15 "])("asks for the rest of %j", (text) =>
    expect(parseIvs(text)).toContain("Enter Attack, Defense, and HP"));

  it.each(["16 15 15", "0 15 15 15", "0 150 15"])("rejects %j", (text) =>
    expect(parseIvs(text)).toContain("from 0 to 15"));
});

describe("stepIv", () => {
  it("changes the number at the cursor and keeps the separators", () => {
    expect(stepIv("0/15/15", 0, -1)).toEqual({ text: "15/15/15", start: 0, end: 2 });
    expect(stepIv("2, 14, 13", 5, 1)).toEqual({ text: "2, 15, 13", start: 3, end: 5 });
    expect(stepIv("2 10 13", 7, -1)?.text).toBe("2 10 12");
  });

  it("stops at 15 and needs three separate numbers", () => {
    expect(stepIv("0 15 15", 3, 1)?.text).toBe("0 15 15");
    expect(stepIv("01515", 0, -1)).toBeUndefined();
  });
});

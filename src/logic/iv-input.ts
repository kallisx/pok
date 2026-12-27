import type { BaseStats } from "../types/pokemon.ts";

const MAX_IV = 15;

const toIvs = ([atk = 0, def = 0, hp = 0]: number[]): BaseStats => ({ atk, def, hp });

/** Every way to read digits without separators as three IVs. */
function splitDigits(digits: string, count = 3): number[][] {
  if (count === 0) return digits === "" ? [[]] : [];
  return [1, 2].flatMap((length) => {
    const part = digits.slice(0, length);
    // "05" is not how anyone writes 5, so a leading 0 stands alone.
    if (part.length < length || (length === 2 && part.startsWith("0")) || Number(part) > MAX_IV) return [];
    return splitDigits(digits.slice(length), count - 1).map((rest) => [Number(part), ...rest]);
  });
}

/** Reads Attack, Defense, and HP from one text, or explains what is wrong with it. */
export function parseIvs(text: string): BaseStats | string {
  // Anything between the numbers separates them, so no separator is wrong.
  const numbers = text.match(/\d+/g) ?? [];
  const [only] = numbers;
  if (numbers.length === 1 && only && only.length > 2) {
    const readings = splitDigits(only);
    if (readings.length > 1) {
      return `${only} can mean ${readings.map((ivs) => ivs.join("/")).join(" or ")}. Put a space between the IVs.`;
    }
    return readings[0] ? toIvs(readings[0]) : "IVs are three numbers from 0 to 15, for example 0 15 15.";
  }
  if (numbers.length > 3 || numbers.some((number) => Number(number) > MAX_IV)) {
    return "IVs are three numbers from 0 to 15, for example 0 15 15.";
  }
  if (numbers.length < 3) return "Enter Attack, Defense, and HP, for example 0 15 15.";
  return toIvs(numbers.map(Number));
}

export interface SteppedText {
  text: string;
  /** Where the changed number is. */
  start: number;
  end: number;
}

/** Changes the number at the cursor by one. Going down from 0 gives 15. */
export function stepIv(text: string, cursor: number, step: 1 | -1): SteppedText | undefined {
  const numbers = [...text.matchAll(/\d+/g)];
  // Without separators it is unclear where a number ends.
  if (numbers.length !== 3) return undefined;
  const match = numbers.find(({ index, 0: digits }) => cursor <= index + digits.length) ?? numbers.at(-1)!;
  const value = Number(match[0]) + step;
  const changed = String(value < 0 ? MAX_IV : Math.min(value, MAX_IV));
  const start = match.index;
  return {
    text: text.slice(0, start) + changed + text.slice(start + match[0].length),
    start,
    end: start + changed.length,
  };
}

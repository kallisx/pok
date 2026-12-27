import { LEAGUES, type League } from "../types/pokemon.ts";

export const COLUMNS = [...LEAGUES, "raid"] as const;
export type Column = (typeof COLUMNS)[number];

export const COLUMN_NAMES: Record<Column, string> = {
  great: "Great",
  ultra: "Ultra",
  master: "Master",
  raid: "Raids",
};

/** Little Cup has no column, but it can still be a reason to keep a Pokémon. */
export const KEEP_USES = [...COLUMNS, "little"] as const;
export type KeepUse = (typeof KEEP_USES)[number];

export const KEEP_USE_NAMES: Record<KeepUse, string> = { ...COLUMN_NAMES, little: "Little Cup" };

export interface Settings {
  /** Visible result columns, in display order. Never empty. */
  columns: Column[];
  /** What the user keeps Pokémon for, whether its column is visible or not. Never empty. */
  keepFor: KeepUse[];
}

/** What still keeps a Pokémon out of the junk list. */
export interface JunkRules {
  leagues: readonly League[];
  raids: boolean;
  littleCup: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  columns: [...COLUMNS],
  keepFor: [...KEEP_USES],
};

export const FULL_PROTECTION: JunkRules = { leagues: LEAGUES, raids: true, littleCup: true };

export function visibleLeagues({ columns }: Settings): League[] {
  return LEAGUES.filter((league) => columns.includes(league));
}

export function junkRules({ keepFor }: Settings): JunkRules {
  return {
    leagues: LEAGUES.filter((league) => keepFor.includes(league)),
    raids: keepFor.includes("raid"),
    littleCup: keepFor.includes("little"),
  };
}

type Stored = Record<string, unknown>;

/** Protects everything unless the user has clearly chosen less. */
function parseKeepFor(stored: Stored, columns: Column[]): KeepUse[] {
  const { keepFor } = stored;
  if (keepFor === undefined) {
    // Before keepFor, there were two options, and one of them followed the visible columns.
    const uses = stored["hiddenCanBeJunk"] === true ? columns : COLUMNS;
    return stored["protectLittleCup"] === false ? [...uses] : [...uses, "little"];
  }
  const isClear =
    Array.isArray(keepFor) &&
    keepFor.length > 0 &&
    keepFor.every((use) => (KEEP_USES as readonly unknown[]).includes(use));
  return isClear ? KEEP_USES.filter((use) => keepFor.includes(use)) : [...KEEP_USES];
}

/** Accepts anything, because stored settings may be old or damaged. */
export function parseSettings(text: string | null): Settings {
  let stored: Stored | null = null;
  try {
    stored = JSON.parse(text ?? "null");
  } catch {
    // Unreadable settings are the same as none.
  }
  if (typeof stored !== "object" || stored === null) return DEFAULT_SETTINGS;
  const wanted: readonly unknown[] = Array.isArray(stored["columns"]) ? stored["columns"] : COLUMNS;
  const known = COLUMNS.filter((column) => wanted.includes(column));
  const columns = known.length > 0 ? known : [...COLUMNS];
  return { columns, keepFor: parseKeepFor(stored, columns) };
}

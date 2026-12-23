import { LEAGUES, type League } from "../types/pokemon.ts";

export const COLUMNS = [...LEAGUES, "raid"] as const;
export type Column = (typeof COLUMNS)[number];

export const COLUMN_NAMES: Record<Column, string> = {
  great: "Great",
  ultra: "Ultra",
  master: "Master",
  raid: "Raids",
};

export interface Settings {
  /** Visible result columns, in display order. Never empty. */
  columns: Column[];
  /** Keeps the top of Little Cup, which has no column, out of the junk list. */
  protectLittleCup: boolean;
  /** Hidden leagues and raids no longer keep a Pokémon out of the junk list. */
  hiddenCanBeJunk: boolean;
}

/** What still keeps a Pokémon out of the junk list. */
export interface JunkRules {
  leagues: readonly League[];
  raids: boolean;
  littleCup: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  columns: [...COLUMNS],
  protectLittleCup: true,
  hiddenCanBeJunk: false,
};

export const FULL_PROTECTION: JunkRules = { leagues: LEAGUES, raids: true, littleCup: true };

export function visibleLeagues({ columns }: Settings): League[] {
  return LEAGUES.filter((league) => columns.includes(league));
}

export function junkRules(settings: Settings): JunkRules {
  const { columns, protectLittleCup, hiddenCanBeJunk } = settings;
  return {
    leagues: hiddenCanBeJunk ? visibleLeagues(settings) : LEAGUES,
    raids: !hiddenCanBeJunk || columns.includes("raid"),
    littleCup: protectLittleCup,
  };
}

/** Accepts anything, because stored settings may be old or damaged. */
export function parseSettings(text: string | null): Settings {
  let stored: Partial<Record<keyof Settings, unknown>> | null = null;
  try {
    stored = JSON.parse(text ?? "null");
  } catch {
    // Unreadable settings are the same as none.
  }
  if (typeof stored !== "object" || stored === null) return DEFAULT_SETTINGS;
  const wanted = Array.isArray(stored.columns) ? stored.columns : COLUMNS;
  const columns = COLUMNS.filter((column) => wanted.includes(column));
  return {
    columns: columns.length > 0 ? columns : [...COLUMNS],
    // Less protection only when it was clearly asked for.
    protectLittleCup: stored.protectLittleCup !== false,
    hiddenCanBeJunk: stored.hiddenCanBeJunk === true,
  };
}

import type { EvolutionLine } from "../types/pokemon.ts";
import type { ViewOptions } from "../logic/filters.ts";
import { COLUMN_NAMES } from "../logic/settings.ts";
import { createPokemonRow } from "./pokemon-row.ts";

function createHeader(label: string, className: string): HTMLTableCellElement {
  const th = document.createElement("th");
  th.scope = "col";
  th.className = className;
  th.textContent = label;
  return th;
}

export interface PokemonTable {
  element: HTMLTableElement;
  show(lines: EvolutionLine[], view: Pick<ViewOptions, "show" | "includeShadow" | "settings">): void;
}

export function createPokemonTable(): PokemonTable {
  const table = document.createElement("table");

  const caption = table.createCaption();
  caption.className = "visually-hidden";
  caption.textContent = "Best PvP tier by league and best raid tier in each evolution line";

  const headerRow = table.createTHead().insertRow();
  const body = table.createTBody();

  // Rows are reused, so filtering is fast and expanded rows stay expanded.
  const caches = new Map<string, Map<string, HTMLElement[]>>();

  return {
    element: table,
    show(lines, { show, includeShadow, settings }) {
      headerRow.replaceChildren(
        createHeader("#", "dex"),
        createHeader("Evolution line", ""),
        ...settings.columns.map((column) => createHeader(COLUMN_NAMES[column], "league")),
      );

      const key = JSON.stringify([show, includeShadow, settings]);
      const cache = caches.get(key) ?? new Map<string, HTMLElement[]>();
      caches.set(key, cache);
      const rows = lines.flatMap((line) => {
        let pair = cache.get(line.lineId);
        if (!pair) {
          pair = createPokemonRow(line, includeShadow, show === "junk", settings);
          cache.set(line.lineId, pair);
        }
        return pair;
      });
      body.replaceChildren(...rows);
    },
  };
}

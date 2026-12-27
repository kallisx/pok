import { findAdvice } from "../logic/advice.ts";
import { selectLines, type ViewOptions } from "../logic/filters.ts";
import { junkSearchText } from "../logic/junk.ts";
import { junkRules, visibleLeagues, type Settings } from "../logic/settings.ts";
import type { EvolutionLine } from "../types/pokemon.ts";
import { element } from "./dom.ts";
import { createJunkPanel } from "./junk-panel.ts";
import { createPokemonTable } from "./pokemon-table.ts";
import { createSearchControls } from "./search-controls.ts";
import { createSearchSummary } from "./search-summary.ts";
import {
  createColumnFields,
  createKeepFields,
  type SettingsFields,
} from "./settings-fields.ts";

/** One tab of the page. */
export interface View {
  element: HTMLElement;
  /** Called when the tab opens and when the settings change. */
  update(settings: Settings): void;
}

export interface ListView extends View {
  query(): string;
}

type OnSettings = (changed: Partial<Settings>) => void;

interface ListParts {
  show: ViewOptions["show"];
  fields?: SettingsFields;
  nothingFound: string;
  /** Above the search field. */
  intro?: HTMLElement;
  /** Between the search field and the table. */
  answer(options: ViewOptions): HTMLElement[];
}

/** A search field and the table of evolution lines that match. */
function createListView(lines: EvolutionLine[], parts: ListParts): ListView {
  let settings: Settings | undefined;
  const answer = element("div");
  answer.setAttribute("aria-live", "polite");
  const count = element("p", "source");
  count.setAttribute("role", "status");
  const table = createPokemonTable(parts.show === "junk");

  const render = () => {
    if (!settings) return;
    const options = { ...controls.read(), settings };
    const selected = selectLines(lines, options);
    table.show(selected, options);
    answer.replaceChildren(...parts.answer(options));
    count.textContent =
      selected.length === 0
        ? parts.nothingFound
        : `${selected.length} evolution line${selected.length === 1 ? "" : "s"}. Select one for details. ★ needs an exclusive move.`;
  };
  const controls = createSearchControls(parts.show, parts.fields, render);

  const view = element("div");
  view.append(...(parts.intro ? [parts.intro] : []), controls.element, answer, count, table.element);
  return {
    element: view,
    query: () => controls.read().query,
    update(changed) {
      settings = changed;
      controls.update(settings);
      render();
    },
  };
}

export function createPokemonView(lines: EvolutionLine[], onSettings: OnSettings): ListView {
  return createListView(lines, {
    show: "all",
    fields: createColumnFields(onSettings),
    nothingFound: "No evolution lines match. Try another name or a lower tier.",
    answer: ({ query, includeShadow, settings }) =>
      createSearchSummary(findAdvice(lines, query, includeShadow, visibleLeagues(settings)), settings),
  });
}

export function createJunkView(lines: EvolutionLine[], onSettings: OnSettings): View {
  const keepFields = createKeepFields(onSettings);
  const panel = element("div");
  const intro = element("div");
  intro.append(keepFields.element, panel);
  const list = createListView(lines, {
    show: "junk",
    nothingFound: "Nothing on the junk list matches.",
    intro,
    answer: () => [],
  });
  return {
    element: list.element,
    update(settings) {
      keepFields.update(settings);
      panel.replaceChildren(createJunkPanel(junkSearchText(lines, junkRules(settings)), settings));
      list.update(settings);
    },
  };
}

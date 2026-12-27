import type { ViewOptions } from "../logic/filters.ts";
import { COLUMNS, type Settings } from "../logic/settings.ts";
import { createButton, createCheckbox, createField, createSearchField, element } from "./dom.ts";
import type { SettingsFields } from "./settings-fields.ts";

/** What this form controls itself. */
export type SearchOptions = Omit<ViewOptions, "settings">;

export interface SearchControls {
  element: HTMLFormElement;
  read(): SearchOptions;
  /** Offers only visible columns for filtering and sorting. */
  update(settings: Settings): void;
}

type Choice<T extends string> = [value: T, label: string];

const LEAGUE_CHOICES: Choice<ViewOptions["league"]>[] = [
  ["any", "Any league"],
  ["great", "Great"],
  ["ultra", "Ultra"],
  ["master", "Master"],
  ["raid", "Raids"],
];
const TIER_CHOICES: Choice<ViewOptions["minTier"]>[] = [
  ["any", "Any tier"],
  ["S", "S only"],
  ["A", "A or better"],
  ["B", "B or better"],
  ["C", "C or better"],
];
const SORT_CHOICES: Choice<ViewOptions["sort"]>[] = [
  ["dex", "Pokédex number"],
  ["great", "Great League rank"],
  ["ultra", "Ultra League rank"],
  ["master", "Master League rank"],
  ["raid", "Raid rank"],
];

function createSelect<T extends string>(choices: Choice<T>[]): HTMLSelectElement {
  const select = element("select");
  select.append(...choices.map(([value, label]) => new Option(label, value)));
  return select;
}

/** Keeps the selected value if it is still offered. Otherwise the first choice applies. */
function limitToColumns(
  select: HTMLSelectElement,
  choices: Choice<string>[],
  columns: readonly string[],
): void {
  const { value } = select;
  const offered = choices.filter(
    ([choice]) => columns.includes(choice) || !(COLUMNS as readonly string[]).includes(choice),
  );
  select.replaceChildren(...offered.map(([choice, label]) => new Option(label, choice)));
  if (offered.some(([choice]) => choice === value)) select.value = value;
}

/**
 * A search field, with everything else behind a button. Calls onChange
 * after every edit. The first choice of each list is the default.
 */
export function createSearchControls(
  show: ViewOptions["show"],
  fields: SettingsFields,
  onChange: () => void,
): SearchControls {
  const [searchLabel, search] = createSearchField("Search", "Name or Pokédex number");
  const league = createSelect(LEAGUE_CHOICES);
  const minTier = createSelect(TIER_CHOICES);
  const sort = createSelect(SORT_CHOICES);
  const shadow = createCheckbox("Include Shadow");

  const choices = element("div", "controls");
  // The junk list has its own rule, so a minimum tier would not make sense there.
  if (show === "all") {
    choices.append(createField("League or raids", league), createField("Minimum tier", minTier));
  }
  choices.append(createField("Sort by", sort), shadow.label);

  const filters = element("div", "panel filters");
  filters.id = `filters-${show}`;
  filters.hidden = true;
  filters.append(choices, fields.element);

  // The junk list also has its protection settings there.
  const name = show === "all" ? "Filters" : "Options";
  const toggle = createButton(name, () => {
    filters.hidden = !filters.hidden;
    toggle.setAttribute("aria-expanded", String(!filters.hidden));
  });
  toggle.setAttribute("aria-expanded", "false");
  toggle.setAttribute("aria-controls", filters.id);

  const bar = element("div", "controls");
  bar.append(searchLabel, toggle);
  const form = element("form");
  form.setAttribute("role", "search");
  form.append(bar, filters);

  let hiddenColumns = 0;
  /** Filters that are out of sight should not be forgotten. */
  const showCount = () => {
    const changed = [league, minTier, sort].filter((select) => select.selectedIndex > 0).length;
    const active = changed + Number(shadow.input.checked) + (show === "all" ? hiddenColumns : 0);
    toggle.textContent = active > 0 ? `${name} (${active})` : name;
  };

  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("input", (event) => {
    // The settings report their own changes.
    if (fields.element.contains(event.target as Node)) return;
    showCount();
    onChange();
  });

  return {
    element: form,
    read: () => ({
      query: search.value,
      show,
      league: league.value as ViewOptions["league"],
      minTier: minTier.value as ViewOptions["minTier"],
      sort: sort.value as ViewOptions["sort"],
      includeShadow: shadow.input.checked,
    }),
    update(settings) {
      fields.update(settings);
      limitToColumns(league, LEAGUE_CHOICES, settings.columns);
      limitToColumns(sort, SORT_CHOICES, settings.columns);
      hiddenColumns = COLUMNS.length - settings.columns.length;
      showCount();
    },
  };
}

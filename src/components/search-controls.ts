import type { ViewOptions } from "../logic/filters.ts";
import { COLUMNS, type Column } from "../logic/settings.ts";

/** What this form controls. The settings panel provides the rest. */
export type SearchOptions = Omit<ViewOptions, "settings">;

export interface SearchControls {
  element: HTMLFormElement;
  /** Offers only visible columns for filtering and sorting, and calls onChange. */
  setColumns(columns: readonly Column[]): void;
}

type Choice<T extends string> = [value: T, label: string];

const SHOW_CHOICES: Choice<ViewOptions["show"]>[] = [
  ["all", "All Pokémon"],
  ["junk", "Junk only"],
];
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

function createLabel(text: string, control: HTMLElement): HTMLLabelElement {
  const label = document.createElement("label");
  const caption = document.createElement("span");
  caption.textContent = text;
  label.append(caption, control);
  return label;
}

function createSelect<T extends string>(choices: Choice<T>[]): HTMLSelectElement {
  const select = document.createElement("select");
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

/** Calls onChange after every edit. The first choice of each list is the default. */
export function createSearchControls(onChange: (options: SearchOptions) => void): SearchControls {
  const search = document.createElement("input");
  search.type = "search";
  search.placeholder = "Name or Pokédex number";
  search.autocomplete = "off";
  search.spellcheck = false;

  const show = createSelect(SHOW_CHOICES);
  const league = createSelect(LEAGUE_CHOICES);
  const minTier = createSelect(TIER_CHOICES);
  const sort = createSelect(SORT_CHOICES);
  const shadow = document.createElement("input");
  shadow.type = "checkbox";

  const searchLabel = createLabel("Search", search);
  searchLabel.className = "search";
  const shadowLabel = createLabel("Include Shadow", shadow);
  shadowLabel.className = "checkbox";

  const form = document.createElement("form");
  form.className = "controls";
  form.setAttribute("role", "search");
  form.append(
    searchLabel,
    createLabel("Show", show),
    createLabel("League or raids", league),
    createLabel("Minimum tier", minTier),
    createLabel("Sort by", sort),
    shadowLabel,
  );

  form.addEventListener("submit", (event) => event.preventDefault());
  const report = () => {
    // These two only define the minimum tier, which the junk view does not use.
    league.disabled = minTier.disabled = show.value === "junk";
    onChange({
      query: search.value,
      show: show.value as ViewOptions["show"],
      league: league.value as ViewOptions["league"],
      minTier: minTier.value as ViewOptions["minTier"],
      sort: sort.value as ViewOptions["sort"],
      includeShadow: shadow.checked,
    });
  };
  form.addEventListener("input", report);
  return {
    element: form,
    setColumns(columns) {
      limitToColumns(league, LEAGUE_CHOICES, columns);
      limitToColumns(sort, SORT_CHOICES, columns);
      report();
    },
  };
}

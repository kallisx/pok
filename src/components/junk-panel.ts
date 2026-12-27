import { COLUMN_NAMES, type JunkRules } from "../logic/settings.ts";
import { LEAGUES } from "../types/pokemon.ts";
import { createButton, element } from "./dom.ts";

/** Says what was checked, and names what the user has chosen to leave out. */
function describeRules({ leagues, raids, littleCup }: JunkRules): string {
  const uses = (included: boolean) => [
    ...LEAGUES.filter((league) => leagues.includes(league) === included).map(
      (league) => `${COLUMN_NAMES[league]} League`,
    ),
    ...(littleCup === included ? ["Little Cup"] : []),
    ...(raids === included ? ["raids"] : []),
  ];
  const ignored = uses(false);
  const checked = `Junk means no known use in ${uses(true).join(", ")}, not even in a single battle role.`;
  return ignored.length === 0
    ? checked
    : `${checked} Your settings ignore ${ignored.join(", ")}, so Pokémon that are only good there are listed as junk.`;
}

/** Explains the junk view and offers the text to paste into Pokémon GO. */
export function createJunkPanel(searchText: string, rules: JunkRules): HTMLElement {
  const text = element("textarea");
  text.readOnly = true;
  text.rows = 4;
  text.value = searchText;
  text.setAttribute("aria-label", "Pokémon GO search text");

  const status = element("span");
  status.setAttribute("role", "status");
  const copy = createButton("Copy search text", async () => {
    try {
      await navigator.clipboard.writeText(searchText);
      status.textContent = "Copied";
    } catch {
      text.select();
      status.textContent = "Could not copy. The text is selected, so copy it yourself.";
    }
  });
  const actions = element("p", "junk-actions");
  actions.append(copy, status);

  const panel = element("section", "panel junk-panel");
  panel.append(
    element("h2", "", "Find these in Pokémon GO"),
    element(
      "p",
      "",
      "Paste this into the search field of your Pokémon storage. It leaves out shiny, Shadow, favorite, lucky, costume, legendary, mythical, Dynamax, XXL, XXS, and 4-star Pokémon, and those with exclusive moves.",
    ),
    text,
    actions,
    element(
      "p",
      "",
      `Transfers cannot be undone, so look through the results first. ${describeRules(rules)} It does not consider other special cups, Max Battles, or your collection. The search words work when the game is in English.`,
    ),
  );
  return panel;
}

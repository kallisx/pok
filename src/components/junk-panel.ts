import type { Settings } from "../logic/settings.ts";
import { createButton, element } from "./dom.ts";
import { ignoredUses, keptUses } from "./labels.ts";

/** Explains the junk view and offers the text to paste into Pokémon GO. */
export function createJunkPanel(searchText: string, settings: Settings): HTMLElement {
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

  const ignored = ignoredUses(settings);
  const panel = element("section", "panel junk-panel");
  panel.append(
    element("h2", "", "Find these in Pokémon GO"),
    element(
      "p",
      "",
      "Paste this into the search field of your Pokémon storage. It leaves out shiny, Shadow, favorite, lucky, costume, legendary, mythical, Dynamax, XXL, XXS, and 4-star Pokémon, and those with exclusive moves.",
    ),
    ...(ignored
      ? [element("p", "ignored", `This includes Pokémon that are only good in ${ignored}.`)]
      : []),
    text,
    actions,
    element(
      "p",
      "",
      `Transfers cannot be undone, so look through the results first. Junk means no known use in ${keptUses(settings)}. Legendaries, regional exclusives, strong gym defenders, and Pokémon that can Mega Evolve are never listed. It does not consider other special cups, Max Battles, or your collection. The search words work when the game is in English.`,
    ),
  );
  return panel;
}

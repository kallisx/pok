/** Explains the junk view and offers the text to paste into Pokémon GO. */
export function createJunkPanel(searchText: string): HTMLElement {
  const panel = document.createElement("section");
  panel.className = "advice junk-panel";

  const heading = document.createElement("h2");
  heading.textContent = "Find these in Pokémon GO";

  const intro = document.createElement("p");
  intro.textContent =
    "Paste this into the search field of your Pokémon storage. It leaves out shiny, Shadow, favorite, lucky, costume, legendary, mythical, Dynamax, XXL, XXS, and 4-star Pokémon, and those with exclusive moves.";

  const text = document.createElement("textarea");
  text.readOnly = true;
  text.rows = 4;
  text.value = searchText;
  text.setAttribute("aria-label", "Pokémon GO search text");

  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Copy search text";
  const status = document.createElement("span");
  status.setAttribute("role", "status");
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(searchText);
      status.textContent = "Copied";
    } catch {
      text.select();
      status.textContent = "Could not copy. The text is selected, so copy it yourself.";
    }
  });
  const actions = document.createElement("p");
  actions.className = "junk-actions";
  actions.append(button, status);

  const warning = document.createElement("p");
  warning.textContent =
    "Transfers cannot be undone, so look through the results first. Junk means no known use in Great, Ultra, or Master League (not even in a single battle role), Little Cup, or raids. It does not consider other special cups, Max Battles, or your collection. The search words work when the game is in English.";

  panel.append(heading, intro, text, actions, warning);
  return panel;
}

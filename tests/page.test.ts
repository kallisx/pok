// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const html = readFileSync("index.html", "utf8");
const body = /<body>([\s\S]*)<\/body>/.exec(html)![1]!.replace(/<script[\s\S]*?<\/script>/, "");

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Nothing matches ${selector}`);
  return found;
};
const texts = (selector: string) =>
  [...document.querySelectorAll(selector)].map((node) => node.textContent);
const labelled = <T extends HTMLElement = HTMLInputElement>(text: string) => {
  const label = [...document.querySelectorAll("label")].find((one) => one.textContent.startsWith(text));
  if (!label) throw new Error(`No field called ${text}`);
  return label.querySelector<T>("input, select")!;
};
const button = (text: string) => {
  const found = [...document.querySelectorAll("button")].find((one) => one.textContent.startsWith(text));
  if (!found) throw new Error(`No button called ${text}`);
  return found;
};
function enter(text: string, value: string | number) {
  const field = labelled(text);
  field.value = String(value);
  field.dispatchEvent(new Event("input", { bubbles: true }));
}
function open(tab: string) {
  location.hash = tab;
  window.dispatchEvent(new Event("hashchange"));
}
function addPokemon(atk: number, def: number, hp: number, cp = "") {
  enter("IVs", `${atk} ${def} ${hp}`);
  enter("CP", cp);
  button("Add to my list").click();
}
const decisions = () => texts(".iv-action strong");
const lineNames = () =>
  [...document.querySelectorAll(".line .toggle")].map((node) => node.getAttribute("aria-label"));

/** Starts the real page with the real data. */
async function load() {
  vi.resetModules();
  document.body.innerHTML = body;
  await import("../src/main.ts");
  await vi.waitFor(() => $("#view > div"));
}

beforeEach(async () => {
  localStorage.clear();
  history.replaceState(null, "", "/");
  vi.stubGlobal("fetch", async (url: string) =>
    new Response(readFileSync(`public/data/${url.split("/").at(-1)}`, "utf8")),
  );
  await load();
});

describe("Pokémon tab", () => {
  it("answers a search right under the search field", () => {
    enter("Search", "mudkip");
    expect($(".answer h2").textContent).toBe("Evolve to Swampert");
    expect(texts(".answer .stop")).toEqual(["Mudkip", "Marshtomp", "Swampert"]);
    expect($(".answer .needs").textContent).toContain("Hydro Cannon");
    // The star is in the boxes too, not only in the text below.
    expect(document.querySelectorAll(".answer .tile").length).toBeGreaterThan(0);
    expect(document.querySelectorAll(".answer .tile .star")).toHaveLength(
      document.querySelectorAll(".answer .tile").length,
    );
    expect(lineNames()).toEqual(["Mudkip → Marshtomp → Swampert"]);
  });

  it("lights the best stop and names only that one of many branches", () => {
    enter("Search", "eevee");
    expect(texts(".line .stop")).toEqual(["Eevee", "Umbreon+7 others"]);
    expect($(".line .stop[data-tier]").textContent).toContain("Umbreon");
    expect(lineNames()[0]).toContain("Sylveon");
  });

  it("keeps the filters out of the way but counts the active ones", () => {
    expect($("#filters-all").hidden).toBe(true);
    button("Filters").click();
    expect($("#filters-all").hidden).toBe(false);
    const all = texts(".line").length;
    enter("Minimum tier", "S");
    expect(texts(".line").length).toBeLessThan(all);
    expect(button("Filters").textContent).toBe("Filters (1)");
  });

  it("hides a league everywhere and remembers it", async () => {
    labelled("Master").click();
    expect(texts("thead th")).toEqual(["#", "Evolution line", "Great", "Ultra", "Raids"]);
    expect(texts("option")).not.toContain("Master League rank");
    await load();
    expect(labelled("Master").checked).toBe(false);
    labelled("Great").click();
    labelled("Ultra").click();
    expect(labelled("Raids").disabled).toBe(true);
  });

  it("shows the best evolution first and folds the weak forms", () => {
    enter("Search", "mudkip");
    $(".toggle").click();
    expect($(".details .member-name").textContent).toBe("Swampert");
    expect($<HTMLDetailsElement>(".other-forms").open).toBe(false);
    expect($(".other-forms summary").textContent).toContain("Marshtomp");
    // Nothing is left out.
    expect(texts(".details .member-name").sort()).toEqual([
      "Marshtomp", "Marshtomp (Shadow)", "Mudkip", "Mudkip (Shadow)", "Swampert", "Swampert (Shadow)",
    ]);
  });
});

describe("Types", () => {
  it("tell forms apart in the details, and are not in the table", () => {
    enter("Search", "ninetales");
    expect(document.querySelector(".types")).toBeNull();
    for (const toggle of document.querySelectorAll<HTMLElement>(".toggle")) toggle.click();
    const types = Object.fromEntries(
      [...document.querySelectorAll(".member-heading")].map((heading) => [
        heading.querySelector(".member-name")!.textContent,
        heading.querySelector(".types")!.textContent,
      ]),
    );
    expect(types).toMatchObject({ Ninetales: "Fire type", "Ninetales (Alolan)": "Ice and Fairy type" });
  });
});

describe("My Pokémon tab", () => {
  beforeEach(() => {
    enter("Search", "mudkip");
    open("#my-pokemon");
  });

  it("continues with the Pokémon that was searched for", () => {
    expect($("nav [aria-current]").textContent).toBe("My Pokémon");
    expect(labelled<HTMLSelectElement>("Pokémon").value).toBe("mudkip");
    expect($(".iv-summary").textContent).toMatch(/^Best use: Swampert in/);
  });

  it("compares several, remembers them, and can undo a removal", async () => {
    for (const ivs of [[0, 15, 15], [2, 14, 13], [15, 15, 15], [7, 3, 9]] satisfies [number, number, number][]) addPokemon(...ivs);
    expect(decisions()).toEqual([
      expect.stringMatching(/^Evolve to Swampert for/),
      expect.stringMatching(/^Evolve to Swampert for/),
      expect.stringMatching(/^Evolve to Swampert for/),
      "Can go",
    ]);
    await load();
    expect(decisions()).toHaveLength(4);
    button("Remove the 1").click();
    expect(decisions()).toHaveLength(3);
    button("Undo").click();
    expect(decisions()).toHaveLength(4);
  });

  it("does not add impossible numbers", () => {
    addPokemon(0, 15, 15, "4000");
    expect($(".iv-summary").textContent).toContain("cannot have this CP");
    addPokemon(16, 15, 15);
    expect($(".iv-summary").textContent).toContain("from 0 to 15");
    expect(decisions()).toEqual([]);
  });

  it("wraps from 0 to 15, and does not add when Enter is pressed in the search", () => {
    const field = labelled("IVs");
    expect(field.value).toBe("0/15/15");
    field.setSelectionRange(0, 0);
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", cancelable: true, bubbles: true }));
    expect(field.value).toBe("15/15/15");
    const event = new KeyboardEvent("keydown", { key: "Enter", cancelable: true, bubbles: true });
    labelled("Find your Pokémon").dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(labelled("IVs"));
  });

  it("explains itself when only raids are shown", () => {
    open("#pokemon");
    for (const league of ["Great", "Ultra", "Master"]) labelled(league).click();
    open("#my-pokemon");
    expect($(".iv-summary").textContent).toContain("Show at least one league");
  });
});

describe("Junk tab", () => {
  const searchText = () => $<HTMLTextAreaElement>("textarea").value;

  it("offers the search text and lists only junk", () => {
    open("#junk");
    expect(searchText()).toMatch(/^[\d,-]+&!shiny&/);
    expect(texts(".junk-members")).toHaveLength(document.querySelectorAll(".line").length);
  });

  it("follows what the user keeps Pokémon for, not the visible columns", () => {
    open("#junk");
    const before = searchText();
    open("#pokemon");
    labelled("Raids").click();
    open("#junk");
    expect(searchText()).toBe(before);
    expect(document.querySelector(".ignored")).toBeNull();
    labelled("Raids").click();
    expect(searchText().length).toBeGreaterThan(before.length);
    expect($(".ignored").textContent).toBe("This includes Pokémon that are only good in raids.");
  });
});

describe("Raids only", () => {
  it("changes the junk list and My Pokémon, and is remembered", async () => {
    open("#junk");
    for (const use of ["Great", "Ultra", "Master", "Little Cup"]) labelled(use).click();
    expect(labelled("Raids").disabled).toBe(true);
    enter("Search", "azumarill");
    expect(lineNames()).toHaveLength(1);
    await load();
    open("#my-pokemon");
    enter("Find", "azumarill");
    addPokemon(0, 15, 15);
    expect(decisions()).toEqual(["Can go"]);
    expect($(".iv-list .ignored").textContent).toContain("Great League");
  });
});

describe("Help tab", () => {
  it("shows the explanations only there", () => {
    expect(document.body.textContent).not.toContain("Battle roles");
    open("#help");
    expect(document.body.textContent).toContain("Battle roles");
  });
});

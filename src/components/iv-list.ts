import {
  planCollection,
  type Collection,
  type Group,
  type Plan,
  type Prospect,
  type SavedPokemon,
  type Verdict,
} from "../logic/collection.ts";
import { verdictFor } from "../logic/iv-evaluation.ts";
import { reachableMembers } from "../logic/line-ranking.ts";
import { COLUMN_NAMES, visibleLeagues, type Settings } from "../logic/settings.ts";
import type { EvolutionLine, League, PokemonPvPData } from "../types/pokemon.ts";
import { KEEP_LABELS, LEAGUE_NAMES } from "./member-details.ts";
import { createTierBadge } from "./tier-badge.ts";

export interface IvList {
  element: HTMLElement;
  /** Shows the group of the selected Pokémon first. */
  show(collection: Collection, settings: Settings, selectedId: string): void;
}

function element(tag: string, className: string, text = ""): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

export const formatPercent = (percent: number) =>
  // Rounds down, so that only the best combination shows 100%.
  `${(Math.floor(percent * 10) / 10).toFixed(1)}%`;

export const describeSaved = ({ ivs: { atk, def, hp }, cp }: SavedPokemon) =>
  `${atk}/${def}/${hp}${cp === undefined ? "" : `, CP ${cp}`}`;

function describeKeptUse(use: League | "raid", leagues: readonly League[]): string {
  if (use === "raid") return "raids";
  // A visible league has its own verdict, unless the level limit rules it out.
  return `${COLUMN_NAMES[use]} League${leagues.includes(use) ? " with XL Candy" : ""}`;
}

/** The exclusive moves that the planned Pokémon need, each named once. */
function describeMoves({ plans }: Group): string {
  const needs = plans.flatMap(({ verdict }) => {
    if (verdict.kind !== "use") return [];
    const { target, ranking } = verdict.prospect;
    return ranking.exclusiveMoves.length > 0
      ? [`${target.name} needs ${ranking.exclusiveMoves.join(", ")}`]
      : [];
  });
  return needs.length > 0 ? `★ ${[...new Set(needs)].join(". ")}` : "";
}

/** The label is the decision, the detail explains it. */
function describeVerdict(verdict: Verdict, leagues: readonly League[]): [label: string, detail: string] {
  switch (verdict.kind) {
    case "use": {
      const { league, target, iv } = verdict.prospect;
      const { level, cp } = iv.build;
      const label = { evolve: "Evolve", "power-up": "Power up", ready: "Ready" }[verdict.action];
      const goal = verdict.action === "evolve" ? `${target.name}, ${LEAGUE_NAMES[league]}` : LEAGUE_NAMES[league];
      const build = `level ${level}${level > 40 ? " (XL)" : ""}, CP ${cp}`;
      return verdict.weak
        ? ["Keep for now", `Your best for ${goal}, but weak IVs`]
        : [label, `${goal}: ${build}`];
    }
    case "keep":
      return ["Keep", `Your best spare for ${verdict.uses.map((use) => describeKeptUse(use, leagues)).join(" and ")}`];
    case "check": {
      const why = verdict.reasons.map((reason) => KEEP_LABELS[reason]).join(". ");
      return ["Your call", why || "Some rankings are missing"];
    }
    case "extra":
      return ["Can go", ""];
  }
}

/** The best form in the league among everything the group can become. */
function headline(group: Group, index: number): Prospect | undefined {
  return group.plans
    .flatMap(({ prospects }) => prospects[index] ?? [])
    .sort((a, b) => a.ranking.rank - b.ranking.rank)[0];
}

function createCell(prospect: Prospect | undefined, usual: PokemonPvPData | undefined): HTMLElement {
  const cell = element("td", "iv-rank");
  if (!prospect) {
    cell.textContent = "–";
    return cell;
  }
  const { iv, target, ranking, tooStrong } = prospect;
  const percent = element("span", "iv-verdict", formatPercent(iv.percent));
  // Good IVs do not help a weak species, so only useful ones get a color.
  if (ranking.tier !== "D") percent.dataset["verdict"] = verdictFor(iv.percent);
  cell.append(percent, element("span", "rank", `#${iv.rank}`));
  if (target !== usual) cell.append(element("span", "rank", target.name));
  if (tooStrong) cell.append(element("span", "rank", "CP too high"));
  return cell;
}

function createGroupTable(
  group: Group,
  leagues: readonly League[],
  onRemove: (pokemon: SavedPokemon[]) => void,
): HTMLElement {
  const section = element("section", "iv-group");
  const members = new Set(group.plans.map(({ member }) => member));
  // An evolution that is also in the list does not need naming twice.
  const roots = [...members].filter(
    (member) => ![...members].some((other) => other !== member && reachableMembers(group.line, other).includes(member)),
  );
  const title = roots.map(({ name }) => name).join(" / ");
  section.append(element("h3", "member-name", title));

  const table = element("table", "iv-table") as HTMLTableElement;
  table.style.setProperty("--leagues", String(leagues.length));
  const header = table.createTHead().insertRow();
  const addHeader = (text: string, className = "") => {
    const cell = element("th", className, text) as HTMLTableCellElement;
    cell.scope = "col";
    header.append(cell);
    return cell;
  };
  addHeader("IVs");
  const usual = leagues.map((league, index) => {
    const best = headline(group, index);
    const cell = addHeader(`${LEAGUE_NAMES[league]} `, "iv-rank");
    if (best) {
      cell.append(createTierBadge(best.ranking));
      if (best.target.name !== title) cell.append(element("span", "rank", best.target.name));
    }
    return best?.target;
  });
  addHeader("What to do", "iv-action");
  addHeader("").append(element("span", "visually-hidden", "Remove"));

  const body = table.createTBody();
  for (const plan of group.plans) body.append(createRow(plan));
  section.append(table);
  const moves = describeMoves(group);
  if (moves) section.append(element("p", "member-notes", moves));
  return section;

  function createRow({ saved, member, prospects, verdict }: Plan): HTMLElement {
    const row = document.createElement("tr");
    row.dataset["verdict"] = verdict.kind;
    const { atk, def, hp } = saved.ivs;
    const name = element("th", "iv-values", `${atk}/${def}/${hp}`) as HTMLTableCellElement;
    name.scope = "row";
    if (saved.cp !== undefined) name.append(element("span", "rank", `CP ${saved.cp}`));
    if (member.name !== title) name.append(element("span", "rank", member.name));

    const action = element("td", "iv-action");
    const [label, detail] = describeVerdict(verdict, leagues);
    action.append(element("strong", "", label), element("span", "rank", detail));

    const remove = element("button", "iv-remove", "×") as HTMLButtonElement;
    remove.type = "button";
    remove.title = "Remove from the list";
    remove.setAttribute("aria-label", `Remove ${member.name} ${describeSaved(saved)} from the list`);
    remove.addEventListener("click", () => onRemove([saved]));
    const removeCell = document.createElement("td");
    removeCell.append(remove);

    row.append(name, ...prospects.map((prospect, index) => createCell(prospect, usual[index])), action, removeCell);
    return row;
  }
}

export function createIvList(
  lines: EvolutionLine[],
  onRemove: (pokemon: SavedPokemon[]) => void,
): IvList {
  const list = element("section", "iv-list");

  return {
    element: list,
    show(collection, settings, selectedId) {
      list.replaceChildren();
      list.hidden = collection.pokemon.length === 0;
      if (list.hidden) return;

      const leagues = visibleLeagues(settings);
      const isSelected = ({ line }: Group) =>
        line.members.some(({ speciesId }) => speciesId === selectedId);
      const groups = planCollection(lines, collection, settings).sort(
        (a, b) => Number(isSelected(b)) - Number(isSelected(a)),
      );
      const plans = groups.flatMap((group) => group.plans);
      const extras = plans.filter(({ verdict }) => verdict.kind === "extra").map(({ saved }) => saved);

      list.append(
        element("h2", "", `My Pokémon (${collection.pokemon.length})`),
        ...groups.map((group) => createGroupTable(group, leagues, onRemove)),
      );
      const unknown = collection.pokemon.length - plans.length;
      if (unknown > 0) {
        list.append(element("p", "member-notes", `${unknown} saved Pokémon cannot be shown, because the current data does not include them.`));
      }
      if (extras.length > 0) {
        const clear = element("button", "button", `Remove the ${extras.length} that can go from this list`) as HTMLButtonElement;
        clear.type = "button";
        clear.addEventListener("click", () => onRemove(extras));
        list.append(clear);
      }
      list.append(
        element(
          "p",
          "member-notes",
          "Can go means that you have a better one for every use, or that the species has no known use. Each league gets a different Pokémon, because one that is powered up for Ultra League is too strong for Great League. The list only knows the IVs and CP you enter. Before a transfer, which cannot be undone, check for shiny, lucky, and costume Pokémon and exclusive moves. The list is saved in this browser only.",
        ),
      );
    },
  };
}

import { junkPart } from "../logic/junk.ts";
import { fallbackRanking, findBestMember } from "../logic/line-ranking.ts";
import { findBestRaider } from "../logic/raids.ts";
import { lineLabel, lineStages } from "../logic/line-label.ts";
import { findBestStop } from "../logic/route.ts";
import { junkRules, type Settings } from "../logic/settings.ts";
import type { EvolutionLine, League, PokemonPvPData } from "../types/pokemon.ts";
import { typeName } from "./labels.ts";
import { createMemberDetails } from "./member-details.ts";
import { createRoute, goalFor } from "./route.ts";
import { createRaidBadge, createTierBadge } from "./tier-badge.ts";

/** Names the member behind a badge, for example "Swampert #72". */
function createCaption(member: PokemonPvPData, result: string): HTMLElement {
  const name = document.createElement("span");
  name.className = "best-name";
  name.textContent = `${member.name} `;
  const caption = document.createElement("span");
  caption.className = "rank";
  caption.append(name);
  if (member.shadow) {
    // Narrow screens hide the name, which already says "(Shadow)".
    const mark = document.createElement("span");
    mark.className = "shadow-mark";
    mark.textContent = "Shadow ";
    caption.append(mark);
  }
  caption.append(result);
  return caption;
}

function createRaidCell(line: EvolutionLine, includeShadow: boolean): HTMLTableCellElement {
  const cell = document.createElement("td");
  cell.className = "league";
  const best = findBestRaider(line, includeShadow);
  cell.append(createRaidBadge(best?.member));
  if (best) {
    cell.append(createCaption(best.member, `#${best.raid.rank} ${typeName(best.raid.type)}`));
  }
  return cell;
}

function createLeagueCell(
  line: EvolutionLine,
  league: League,
  includeShadow: boolean,
): HTMLTableCellElement {
  const cell = document.createElement("td");
  cell.className = "league";

  const best = findBestMember(line, league, includeShadow);
  cell.append(createTierBadge(best?.ranking ?? fallbackRanking(line, league, includeShadow)));
  if (best) cell.append(createCaption(best.member, `#${best.ranking.rank}`));
  return cell;
}

/** Returns the summary row and its hidden details row. */
export function createPokemonRow(
  line: EvolutionLine,
  includeShadow: boolean,
  markJunk: boolean,
  settings: Settings,
): HTMLTableRowElement[] {
  const shown = markJunk ? junkPart(line, includeShadow, junkRules(settings)) : line;
  const detailsId = `details-${markJunk ? "junk-" : ""}${line.lineId}`;

  const row = document.createElement("tr");
  row.className = "line";

  const dex = document.createElement("td");
  dex.className = "dex";
  dex.textContent = String(line.dex).padStart(3, "0");

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "toggle";
  const best = findBestStop(shown, includeShadow, settings.columns);
  toggle.append(createRoute(lineStages(line), best && goalFor(best.member, best.tier)));
  // The route leaves out names when there are many branches.
  toggle.setAttribute("aria-label", lineLabel(line));
  toggle.title = lineLabel(line);
  toggle.setAttribute("aria-expanded", "false");
  toggle.setAttribute("aria-controls", detailsId);

  const name = document.createElement("th");
  name.scope = "row";
  name.append(toggle);
  if (markJunk) {
    const junk = document.createElement("p");
    junk.className = "junk-members";
    const names = shown.members.map((member) => member.name);
    junk.textContent = `Junk: ${names.join(", ")}`;
    name.append(junk);
  }

  row.append(
    dex,
    name,
    ...settings.columns.map((column) =>
      column === "raid"
        ? createRaidCell(shown, includeShadow)
        : createLeagueCell(shown, column, includeShadow),
    ),
  );

  const detailsRow = document.createElement("tr");
  detailsRow.id = detailsId;
  detailsRow.className = "details";
  detailsRow.hidden = true;
  const detailsCell = detailsRow.insertCell();
  detailsCell.colSpan = row.cells.length;

  // The button covers keyboard and screen readers; its clicks bubble up to here.
  row.addEventListener("click", () => {
    const expand = detailsRow.hidden;
    if (expand && !detailsCell.hasChildNodes()) {
      detailsCell.append(createMemberDetails(line, includeShadow, settings.columns));
    }
    detailsRow.hidden = !expand;
    toggle.setAttribute("aria-expanded", String(expand));
  });

  return [row, detailsRow];
}

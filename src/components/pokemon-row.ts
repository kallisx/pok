import { junkMembers } from "../logic/junk.ts";
import { fallbackRanking, findBestMember } from "../logic/line-ranking.ts";
import { lineLabel } from "../logic/line-label.ts";
import { LEAGUES, type EvolutionLine, type League } from "../types/pokemon.ts";
import { createMemberDetails } from "./member-details.ts";
import { createTierBadge } from "./tier-badge.ts";

function createLeagueCell(
  line: EvolutionLine,
  league: League,
  includeShadow: boolean,
): HTMLTableCellElement {
  const cell = document.createElement("td");
  cell.className = "league";

  const best = findBestMember(line, league, includeShadow);
  cell.append(createTierBadge(best?.ranking ?? fallbackRanking(line, league, includeShadow)));
  if (best) {
    const name = document.createElement("span");
    name.className = "best-name";
    name.textContent = `${best.member.name} `;
    const caption = document.createElement("span");
    caption.className = "rank";
    caption.append(name);
    if (best.member.shadow) {
      // Narrow screens hide the name, which already says "(Shadow)".
      const mark = document.createElement("span");
      mark.className = "shadow-mark";
      mark.textContent = "Shadow ";
      caption.append(mark);
    }
    caption.append(`#${best.ranking.rank}`);
    cell.append(caption);
  }
  return cell;
}

/** Returns the summary row and its hidden details row. */
export function createPokemonRow(
  line: EvolutionLine,
  includeShadow: boolean,
  markJunk: boolean,
): HTMLTableRowElement[] {
  const detailsId = `details-${line.lineId}`;

  const row = document.createElement("tr");
  row.className = "line";

  const dex = document.createElement("td");
  dex.className = "dex";
  dex.textContent = String(line.dex).padStart(3, "0");

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "toggle";
  toggle.textContent = lineLabel(line);
  toggle.setAttribute("aria-expanded", "false");
  toggle.setAttribute("aria-controls", detailsId);

  const name = document.createElement("th");
  name.scope = "row";
  name.append(toggle);
  if (markJunk) {
    const junk = document.createElement("p");
    junk.className = "junk-members";
    const names = junkMembers(line, includeShadow).map((member) => member.name);
    junk.textContent = `Junk: ${names.join(", ")}`;
    name.append(junk);
  }

  row.append(dex, name, ...LEAGUES.map((league) => createLeagueCell(line, league, includeShadow)));

  const detailsRow = document.createElement("tr");
  detailsRow.id = detailsId;
  detailsRow.className = "details";
  detailsRow.hidden = true;
  const detailsCell = detailsRow.insertCell();
  detailsCell.colSpan = 2 + LEAGUES.length;

  // The button covers keyboard and screen readers; its clicks bubble up to here.
  row.addEventListener("click", () => {
    const expand = detailsRow.hidden;
    if (expand && !detailsCell.hasChildNodes()) detailsCell.append(createMemberDetails(line, includeShadow));
    detailsRow.hidden = !expand;
    toggle.setAttribute("aria-expanded", String(expand));
  });

  return [row, detailsRow];
}

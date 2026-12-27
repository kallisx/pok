import { COLUMN_NAMES } from "../logic/settings.ts";
import type { KeepReason, League, Role } from "../types/pokemon.ts";

export const LEAGUE_NAMES: Record<League, string> = COLUMN_NAMES;

export const ROLE_NAMES: Record<Role, string> = {
  lead: "lead",
  closer: "closer",
  switch: "safe switch",
  charger: "charger",
  attacker: "attacker",
};

export const KEEP_LABELS: Record<KeepReason, string> = {
  legendary: "Legendary",
  mythical: "Mythical",
  "ultra-beast": "Ultra Beast",
  "region-exclusive": "Found only in some regions",
  mega: "Can Mega Evolve or undergo Primal Reversion",
  "future-evolution": "Has an evolution or form that is not released yet",
  "event-evolution": "May evolve into a regional form during special events",
  "gym-defender": "Strong gym defender",
  "little-cup": "Top 100 in Little Cup",
  "hard-to-find": "Hard to find",
};

export function typeName(type: string): string {
  return type.charAt(0).toUpperCase() + type.slice(1);
}

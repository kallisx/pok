import { parseSettings, type Settings } from "../logic/settings.ts";

const KEY = "pok-settings";

export function loadSettings(): Settings {
  try {
    return parseSettings(localStorage.getItem(KEY));
  } catch {
    return parseSettings(null);
  }
}

/** Browsers may block storage. The settings then last until the page is closed. */
export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Nothing to do.
  }
}

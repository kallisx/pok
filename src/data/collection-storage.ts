import { parseCollection, type Collection } from "../logic/collection.ts";

const KEY = "pok-collection";

export function loadCollection(): Collection {
  try {
    return parseCollection(localStorage.getItem(KEY));
  } catch {
    return parseCollection(null);
  }
}

/** Returns false if the browser did not store it. */
export function saveCollection(collection: Collection): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(collection));
    return true;
  } catch {
    return false;
  }
}

/** Follows changes made in other tabs, so that one tab does not overwrite the other. */
export function watchCollection(onChange: (collection: Collection) => void): void {
  window.addEventListener("storage", ({ key }) => {
    if (key === KEY || key === null) onChange(loadCollection());
  });
}

// Debounced, serialized autosave with no React in it, so it can be unit-tested.
//
//   const saver = createAutosaver({ initial, save, onStatus });
//   saver.change(newValue);   // call on every edit; saves `delay` ms after the last one
//   saver.flush();            // save right now (blur, leaving the page, unmount)
//
// Status values: "idle" | "dirty" | "saving" | "saved" | "error".
// Saves never overlap: a save always finishes before the next one starts, and the
// newest value always wins.

const unsaved = new Set(); // every autosaver that currently has unsaved changes

if (typeof window !== "undefined") {
  // Closing the tab with unsaved text shows the browser's "Leave site?" prompt.
  window.addEventListener("beforeunload", (e) => {
    if (unsaved.size > 0) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
}

export function createAutosaver({ initial, save, onStatus = () => {}, delay = 1000, isEqual = Object.is }) {
  let saved = initial;
  let latest = initial;
  let timer = null;
  let chain = Promise.resolve();
  const api = {};

  const isDirty = () => !isEqual(latest, saved);
  const track = () => (isDirty() ? unsaved.add(api) : unsaved.delete(api));

  async function run() {
    if (!isDirty()) return;
    const value = latest;
    onStatus("saving");
    try {
      await save(value);
      saved = value;
      track();
      onStatus(isDirty() ? "dirty" : "saved");
    } catch {
      onStatus("error"); // stays dirty: the next edit, blur or unmount tries again
    }
  }

  api.change = (value) => {
    latest = value;
    clearTimeout(timer);
    timer = null;
    track();
    if (!isDirty()) return onStatus("idle");
    onStatus("dirty");
    timer = setTimeout(api.flush, delay);
  };
  api.flush = () => {
    clearTimeout(timer);
    timer = null;
    chain = chain.then(run);
    return chain;
  };
  api.isDirty = isDirty;
  return api;
}

export const hasUnsavedChanges = () => unsaved.size > 0;

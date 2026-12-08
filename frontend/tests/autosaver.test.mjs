import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { createAutosaver, hasUnsavedChanges } from "../src/utils/autosaver.js";

const setup = (save = async () => {}, opts = {}) => {
  const statuses = [];
  const saver = createAutosaver({ initial: "", save, onStatus: (s) => statuses.push(s), delay: 1000, ...opts });
  return { saver, statuses };
};

test("saves once, 1s after the last keystroke", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const saved = [];
  const { saver, statuses } = setup(async (v) => saved.push(v));
  saver.change("h");
  mock.timers.tick(600);
  saver.change("he");
  mock.timers.tick(600); // only 600ms since the last edit: nothing yet
  assert.deepEqual(saved, []);
  mock.timers.tick(400);
  await saver.flush();
  assert.deepEqual(saved, ["he"]);
  assert.equal(statuses.at(-1), "saved");
  assert.equal(hasUnsavedChanges(), false);
  mock.timers.reset();
});

test("flush saves immediately and does nothing when there is nothing new", async () => {
  const saved = [];
  const { saver } = setup(async (v) => saved.push(v));
  await saver.flush();
  assert.deepEqual(saved, []); // unchanged: no request
  saver.change("x");
  assert.equal(hasUnsavedChanges(), true); // the tab-close warning would show
  await saver.flush();
  await saver.flush();
  assert.deepEqual(saved, ["x"]); // saved once, not twice
});

test("typing back to the saved text cancels the save", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const saved = [];
  const { saver, statuses } = setup(async (v) => saved.push(v));
  saver.change("a");
  saver.change("");
  mock.timers.tick(2000);
  await saver.flush();
  assert.deepEqual(saved, []);
  assert.equal(statuses.at(-1), "idle");
  mock.timers.reset();
});

test("an edit made while a save is in flight is saved next, never in parallel", async () => {
  let active = 0;
  let maxActive = 0;
  const saved = [];
  let started;
  const firstSaveStarted = new Promise((r) => (started = r));
  let release;
  const gate = new Promise((r) => (release = r));
  const save = async (v) => {
    active += 1;
    maxActive = Math.max(maxActive, active);
    started();
    if (v === "first") await gate; // hold the first save open
    saved.push(v);
    active -= 1;
  };
  const { saver, statuses } = setup(save);
  saver.change("first");
  const p1 = saver.flush();
  await firstSaveStarted; // the first request is now in flight
  saver.change("second");
  const p2 = saver.flush(); // asks to save again while the first is still running
  release();
  await Promise.all([p1, p2]);
  assert.equal(maxActive, 1); // never two requests at once
  assert.deepEqual(saved, ["first", "second"]); // in order; the newest text is what ends up stored
  assert.equal(statuses.at(-1), "saved");
});

test("edits made right before a flush are saved as one request with the newest text", async () => {
  const saved = [];
  const { saver } = setup(async (v) => saved.push(v));
  saver.change("first");
  const p1 = saver.flush();
  saver.change("second");
  const p2 = saver.flush();
  await Promise.all([p1, p2]);
  assert.deepEqual(saved, ["second"]);
});

test("a failed save keeps the text dirty and the next flush retries it", async () => {
  let fail = true;
  const saved = [];
  const { saver, statuses } = setup(async (v) => {
    if (fail) throw new Error("offline");
    saved.push(v);
  });
  saver.change("note");
  await saver.flush();
  assert.equal(statuses.at(-1), "error");
  assert.equal(saver.isDirty(), true);
  fail = false;
  await saver.flush();
  assert.deepEqual(saved, ["note"]);
  assert.equal(statuses.at(-1), "saved");
});

test("objects can use a custom equality check", async () => {
  const saved = [];
  const same = (a, b) => a.t === b.t;
  const { saver } = setup(async (v) => saved.push(v), { initial: { t: "a" }, isEqual: same });
  saver.change({ t: "a" }); // a new object with the same text is not a change
  await saver.flush();
  assert.deepEqual(saved, []);
  saver.change({ t: "b" });
  await saver.flush();
  assert.deepEqual(saved, [{ t: "b" }]);
});

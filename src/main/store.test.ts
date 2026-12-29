import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, onTestFinished, test } from "vitest";
import { Store } from "./store";

function setup() {
  const dir = mkdtempSync(path.join(tmpdir(), "eft-store-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  return { dir, file: path.join(dir, "data.json") };
}

test("saves corrections per mode and loads them again", () => {
  const { file } = setup();
  const time = "2026-12-10 10:00:00.000";
  new Store(file).update((data) => {
    data.modes.pve.quests.q1 = { status: "completed", time };
    data.modes.pve.objectives.q2 = { o1: time };
  });
  const { modes } = new Store(file).data;
  expect(modes.pve.quests).toEqual({ q1: { status: "completed", time } });
  expect(modes.pve.objectives).toEqual({ q2: { o1: time } });
  expect(modes.regular.quests).toEqual({});
});

test("keeps a damaged file instead of overwriting it", () => {
  const { dir, file } = setup();
  writeFileSync(file, '{"logsDir": "D:');
  const store = new Store(file);
  store.update((data) => (data.logsDir = "new"));
  expect(readdirSync(dir)).toHaveLength(2);
  expect(readFileSync(store.damagedCopy!, "utf8")).toBe('{"logsDir": "D:');
});

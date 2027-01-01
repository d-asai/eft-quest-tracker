import assert from "node:assert/strict";
import { appendFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "vitest";
import { LogParser, QuestWatcher, findTask, thingsToBring } from "./quest-watcher.mjs";

// Synthetic entries. The redacted sample in fixtures/ is from a real game log (1.4.0.0).
const quest = (time, type, id) =>
  `2026-12-29 ${time} +00:00|Info|push-notifications|Got notification | ChatMessageReceived\r\n` +
  JSON.stringify({ type: "new_message", dialogId: "trader", message: { type, templateId: `${id} description`, text: "héllo {}" } }, null, 2).replaceAll("\n", "\r\n") +
  "\r\n";
const mode = (time, name) => `2026-12-29 ${time} +00:00|Info|application|Session mode: ${name}\r\n`;

async function setup(t) {
  const root = await mkdtemp(path.join(tmpdir(), "eft-"));
  t.onTestFinished(() => rm(root, { recursive: true, force: true }));
  const session = async (name) => {
    const dir = path.join(root, `log_${name}`);
    await mkdir(dir);
    const file = (kind) => path.join(dir, `${name} ${kind}_000.log`);
    return { app: file("application"), notes: file("push-notifications") };
  };
  return { root, session };
}

const nextChange = (watcher) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("no change event")), 2000);
    watcher.once("change", (change) => (clearTimeout(timer), resolve(change)));
  });

test("parses an entry split at any point", () => {
  const text = quest("10:00:00.000", 10, "q1");
  for (let i = 0; i <= text.length; i++) {
    const parser = new LogParser();
    assert.deepEqual([...parser.push(text.slice(0, i)), ...parser.push(text.slice(i))], [
      { kind: "quest", time: "2026-12-29 10:00:00.000", taskId: "q1", traderId: "trader", status: "started" },
    ]);
  }
});

test("ignores other messages and survives malformed JSON", () => {
  const parser = new LogParser();
  const broken = "2026-12-29 10:00:00.000|Info|x|Got notification | ChatMessageReceived\n{\n  oops\n}\n";
  assert.deepEqual(parser.push(quest("10:00:00.000", 4, "flea") + broken), []);
  assert.equal(parser.push(quest("10:00:01.000", 12, "q1")).length, 1);
});

test("replays history, keeps modes apart, then reports live changes", async (t) => {
  const { root, session } = await setup(t);
  const one = await session("2026.12.29_9-00-00_1.0");
  await writeFile(one.app, mode("09:00:00.000", "Regular") + mode("09:30:00.000", "Pve"));
  await writeFile(one.notes, quest("09:10:00.000", 10, "q1") + quest("09:11:00.000", 10, "q2") + quest("09:12:00.000", 12, "q2") + quest("09:40:00.000", 10, "q3"));

  const watcher = new QuestWatcher(root, { pollMs: 20 });
  t.onTestFinished(() => watcher.stop());
  await watcher.start();
  assert.deepEqual(watcher.active("regular").map((q) => q.taskId), ["q1"]);
  assert.deepEqual(watcher.active("pve").map((q) => q.taskId), ["q3"]);

  let change = nextChange(watcher);
  await appendFile(one.notes, quest("09:50:00.000", 12, "q3"));
  assert.deepEqual(await change, { taskId: "q3", traderId: "trader", status: "finished", mode: "pve", time: "2026-12-29 09:50:00.000" });

  // Game restart: a new folder appears (and 10-00 must sort after 9-00).
  change = nextChange(watcher);
  const two = await session("2026.12.29_10-00-00_1.0");
  await writeFile(two.app, mode("10:00:00.000", "Regular"));
  await writeFile(two.notes, quest("10:05:00.000", 11, "q1"));
  assert.equal((await change).status, "failed");
  assert.deepEqual(watcher.active("regular"), []);
});

test("reports mode switches and repeated events", async (t) => {
  const { root, session } = await setup(t);
  const one = await session("2026.12.29_9-00-00_1.0");
  await writeFile(one.app, mode("09:00:00.000", "Regular"));
  await writeFile(one.notes, quest("09:10:00.000", 10, "q1"));
  const watcher = new QuestWatcher(root, { pollMs: 20 });
  t.onTestFinished(() => watcher.stop());
  await watcher.start();
  assert.equal(watcher.currentMode, "regular");

  const change = nextChange(watcher);
  await appendFile(one.notes, quest("09:30:00.000", 10, "q1"));
  assert.equal((await change).time, "2026-12-29 09:30:00.000");

  const switched = new Promise((resolve) => watcher.once("mode", resolve));
  await appendFile(one.app, mode("09:40:00.000", "PvpSeason"));
  assert.equal(await switched, "seasonal");
});

test("reports the map the game is loading", async (t) => {
  const { root, session } = await setup(t);
  const { app } = await session("2026.12.29_9-00-00_1.0");
  const load = (time, map) => `2026-12-29 ${time}|1.0|Info|application|scene preset path:maps/${map}.bundle rcid:${map}.asset\n`;
  await writeFile(app, mode("09:00:00.000", "Regular") + load("09:10:00.000", "customs_preset"));
  const watcher = new QuestWatcher(root, { pollMs: 20 });
  t.onTestFinished(() => watcher.stop());
  await watcher.start();
  assert.equal(watcher.currentMap?.scene, "maps/customs_preset.bundle");

  const loaded = new Promise((resolve) => watcher.once("map", resolve));
  await appendFile(app, load("09:50:00.000", "woods_preset"));
  assert.deepEqual(await loaded, { kind: "map", time: "2026-12-29 09:50:00.000", scene: "maps/woods_preset.bundle" });
});

test("--since skips quests from an earlier wipe", async (t) => {
  const { root, session } = await setup(t);
  const { app, notes } = await session("2026.12.29_9-00-00_1.0");
  await writeFile(app, mode("09:00:00.000", "Regular"));
  await writeFile(notes, quest("09:10:00.000", 10, "old"));
  const watcher = new QuestWatcher(root, { since: "2026-12-30", pollMs: 20 });
  t.onTestFinished(() => watcher.stop());
  await watcher.start();
  assert.deepEqual(watcher.active("regular"), []);
});

test("lists keys, markers and items to plant, but not items to hand in", () => {
  const task = {
    objectives: [
      { type: "visit", optional: false, requiredKeys: [[{ name: "Key A" }, { name: "Key B" }], [{ name: "Key C" }]] },
      { type: "mark", optional: false, markerItem: { name: "MS2000 Marker" } },
      { type: "mark", optional: false, markerItem: { name: "MS2000 Marker" } },
      { type: "plantItem", optional: false, count: 2, foundInRaid: false, items: [{ name: "Camera" }] },
      { type: "giveItem", optional: false, count: 5, foundInRaid: true, items: [{ name: "Salewa" }] },
    ],
  };
  assert.deepEqual(thingsToBring(task), ["Key: Key A or Key B", "Key: Key C", "2x Camera", "2x MS2000 Marker"]);
});

test("reads a redacted sample from a real game log", async () => {
  const sample = (name) => readFile(new URL(`./fixtures/${name}.txt`, import.meta.url), "utf8");
  assert.deepEqual(new LogParser().push(await sample("application")), [
    { kind: "mode", time: "2026-01-01 10:00:00.000", mode: "regular" },
  ]);
  const taskId = "5a27bb1e86f7741f27621b7e";
  const traderId = "000000000000000000000002";
  assert.deepEqual(new LogParser().push(await sample("push-notifications")), [
    { kind: "quest", time: "2026-01-01 10:01:00.000", taskId, traderId, status: "started" },
    { kind: "quest", time: "2026-01-01 10:02:00.000", taskId, traderId, status: "finished" },
  ]);
});

test("recognises the PvpSeason session mode", () => {
  const line = "2026-01-01 10:00:00.000|1.4.0.0.49581|Info|application|Session mode: PvpSeason\r\n";
  assert.equal(new LogParser().push(line)[0].mode, "seasonal");
});

test("looks up seasonal quests in seasonal data first, then regular", () => {
  const tasks = { regular: new Map([["a", "regular a"], ["b", "regular b"]]), seasonal: new Map([["a", "seasonal a"]]) };
  assert.equal(findTask(tasks, { mode: "seasonal", taskId: "a" }), "seasonal a");
  assert.equal(findTask(tasks, { mode: "seasonal", taskId: "b" }), "regular b");
  assert.equal(findTask(tasks, { mode: "pve", taskId: "missing" }), undefined);
});

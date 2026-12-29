import assert from "node:assert/strict";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "vitest";
import { fetchTasks } from "./quest-watcher.mjs";
import { getData, getWikiPage } from "./tarkov-api.mjs";

const HOUR = 60 * 60 * 1000;

async function setup(t) {
  const cacheDir = await mkdtemp(path.join(tmpdir(), "eft-cache-"));
  t.onTestFinished(() => rm(cacheDir, { recursive: true, force: true }));
  const api = { calls: 0, stale: 0, value: "first", down: false };
  const fetch = async () => {
    api.calls++;
    if (api.down) throw new Error("offline");
    return Response.json({ data: { value: api.value } });
  };
  const onStale = () => api.stale++;
  const read = (hoursLater = 0) => getData("regular/x", { cacheDir, fetch, onStale, now: () => Date.now() + hoursLater * HOUR });
  return { cacheDir, api, read };
}

test("uses the disk cache for 12 hours, then refreshes", async (t) => {
  const { api, read } = await setup(t);
  assert.equal((await read()).value, "first");
  api.value = "second";
  assert.equal((await read(11.9)).value, "first");
  assert.equal(api.calls, 1);
  assert.equal((await read(12.1)).value, "second");
});

test("falls back to an old cache when the API is down, and fails without one", async (t) => {
  const { api, read } = await setup(t);
  api.down = true;
  await assert.rejects(read(), /offline/);
  api.down = false;
  await read();
  api.down = true;
  assert.equal(api.stale, 0);
  assert.equal((await read(100)).value, "first");
  assert.equal(api.stale, 1);
});

test("keeps the last loose loot while tarkov.dev lists none", async (t) => {
  const { cacheDir } = await setup(t);
  const spot = (item) => [{ items: [item], position: { x: 1, y: 2, z: 3 } }];
  const answer = { maps: { m1: { extracts: ["old"], lootLoose: spot("k1") }, m2: { lootLoose: [] } } };
  let calls = 0;
  const fetch = async () => (calls++, Response.json({ data: answer }));
  const start = Date.now();
  const read = (hours) => getData("regular/maps", { cacheDir, fetch, now: () => start + hours * HOUR });
  await read(0);

  answer.maps = { m1: { extracts: ["new"], lootLoose: [] }, m2: { lootLoose: [] }, m3: {} };
  const kept = await read(13);
  assert.deepEqual(kept.maps.m1, { extracts: ["new"], lootLoose: spot("k1") });
  assert.deepEqual(kept.maps.m3.lootLoose, []);
  assert.ok(Math.abs(kept.looseLootFrom - start) < 60_000);
  assert.equal((await read(26)).looseLootFrom, kept.looseLootFrom);

  answer.maps.m1.lootLoose = spot("k2");
  const back = await read(1); // Incomplete data is not kept for 12 hours.
  assert.deepEqual(back.maps.m1.lootLoose, spot("k2"));
  assert.equal(back.looseLootFrom, undefined);
  await read(11);
  assert.equal(calls, 4);
});

test("asks again soon when there never was any loose loot", async (t) => {
  const { cacheDir } = await setup(t);
  const answer = { maps: { m1: { lootLoose: [] } } };
  const fetch = async () => Response.json({ data: answer });
  const read = (hours) => getData("regular/maps", { cacheDir, fetch, now: () => Date.now() + hours * HOUR });
  assert.equal((await read(0)).looseLootFrom, undefined);
  answer.maps.m1.lootLoose = [{ items: ["k1"] }];
  assert.equal((await read(1)).maps.m1.lootLoose.length, 1);
});

test("loads a wiki page by its link, and nothing from elsewhere", async (t) => {
  const { cacheDir } = await setup(t);
  const asked = [];
  const answer = { parse: { text: "<p>Guide</p>" } };
  const fetch = async (url) => (asked.push(new URL(url)), Response.json(answer));
  const link = "https://escapefromtarkov.fandom.com/wiki/What%3F_-_Part_1";
  assert.equal(await getWikiPage(link, { cacheDir, fetch }), "<p>Guide</p>");
  assert.equal(await getWikiPage(link, { cacheDir, fetch }), "<p>Guide</p>");
  assert.equal(asked.length, 1);
  assert.equal(asked[0].searchParams.get("page"), "What?_-_Part_1");
  assert.throws(() => getWikiPage("https://example.com/wiki/Debut", { cacheDir, fetch }), /Not a wiki page/);
  delete answer.parse;
  await assert.rejects(getWikiPage("https://escapefromtarkov.fandom.com/wiki/Gone", { cacheDir, fetch }), /No data/);
});

test("replaces a damaged cache file", async (t) => {
  const { cacheDir, read } = await setup(t);
  await read();
  const [file] = await readdir(cacheDir);
  await writeFile(path.join(cacheDir, file), '{"data":');
  assert.equal((await read()).value, "first");
});

test("resolves task references to names without losing the objective id", async (t) => {
  const { cacheDir } = await setup(t);
  const data = {
    tasks: { tasks: { q1: { id: "q1", name: "q1 name", trader: "t1", objectives: [{ id: "o1", description: "o1", type: "mark", maps: ["m1"], requiredKeys: [["k1", "k2"]], markerItem: "i1", questItem: "x1" }, { id: "o2", type: "useItem", useAny: ["i1"] }] } }, questItems: { x1: { name: "x1 Name" } } },
    tasks_en: { "q1 name": "Quest", o1: "Mark it", "x1 Name": "Folder" },
    items: { items: { k1: { name: "k1 Name" }, k2: { name: "k2 Name" }, i1: { name: "i1 Name" } } },
    items_en: { "k1 Name": "Key 1", "k2 Name": "Key 2", "i1 Name": "Marker" },
    maps: { maps: { m1: { name: "m1 Name" } } },
    maps_en: { "m1 Name": "Customs" },
    traders: { t1: { name: "t1 Nickname" } },
    traders_en: { "t1 Nickname": "Prapor" },
  };
  const fetch = async (url) => Response.json({ data: data[url.split("/").pop()] });
  const task = (await fetchTasks("regular", { cacheDir, fetch })).get("q1");
  assert.equal(`${task.name} - ${task.trader.name}`, "Quest - Prapor");
  const [objective, use] = task.objectives;
  assert.equal(objective.id, "o1");
  assert.equal(objective.description, "Mark it");
  assert.deepEqual(objective.maps, [{ id: "m1", name: "Customs" }]);
  assert.deepEqual(objective.requiredKeys, [[{ id: "k1", name: "Key 1" }, { id: "k2", name: "Key 2" }]]);
  assert.deepEqual(objective.markerItem, { id: "i1", name: "Marker" });
  assert.deepEqual(objective.questItem, { id: "x1", name: "Folder" });
  assert.deepEqual(use.items, [{ id: "i1", name: "Marker" }]);
});

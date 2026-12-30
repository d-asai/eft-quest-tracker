import { parentPort, workerData } from "node:worker_threads";
import { fetchTasks } from "../../quest-watcher.mjs";
import { getData } from "../../tarkov-api.mjs";
import { MODES, type Mode } from "../shared/types";
import { indexItems, type IndexedItem } from "./item-uses";
import { keepMapData, type MapData } from "./map-spots";

// Runs in a worker thread. The raw data needs several hundred MB for a moment, which Windows gets back when
// the thread ends, and the app stays responsive meanwhile.

export type LoadResult =
  | { mode: Mode; error: string }
  /** savedAt is the age of the oldest outdated copy that had to be used, or Infinity. */
  | { mode: Mode; tasks: Map<string, any>; items: IndexedItem[]; mapData: MapData; savedAt: number };

const GAME_MODE = { regular: "regular", pve: "pve", seasonal: "pvp-season" } as const;

async function load(mode: Mode): Promise<LoadResult> {
  let savedAt = Infinity;
  const options = { cacheDir: workerData.cacheDir as string, onStale: (time: number) => (savedAt = Math.min(savedAt, time)) };
  try {
    const tasks = await fetchTasks(GAME_MODE[mode], options);
    const [maps, names, { items }, { questItems }, itemNames] = await Promise.all(
      ["maps", "maps_en", "items", "tasks", "items_en"].map((name) => getData(`${GAME_MODE[mode]}/${name}`, options)),
    );
    return {
      mode,
      tasks,
      items: indexItems(tasks, items, itemNames),
      mapData: keepMapData(maps, names, { ...questItems, ...items }, itemNames),
      savedAt,
    };
  } catch (error) {
    return { mode, error: (error as Error).message };
  }
}

for (const mode of MODES) parentPort!.postMessage(await load(mode));

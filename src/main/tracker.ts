import { EventEmitter } from "node:events";
import path from "node:path";
import { findTask, QuestWatcher } from "../../quest-watcher.mjs";
import { getWikiPage } from "../../tarkov-api.mjs";
import { localTime, resolveQuest } from "../shared/corrections";
import { MODES, type AppState, type ItemInfo, type ItemSearch, type ManualStatus, type MapSpots, type Mode, type Named, type TaskOption } from "../shared/types";
import { findLogsDir, hasSessions } from "./find-logs";
import { findUses, type IndexedItem } from "./item-uses";
import type { LoadResult } from "./load-data";
import createLoader from "./load-data?nodeWorker";
import { findItemInfo, findItemMaps, findMapByScene, findSpots, type MapData } from "./map-spots";
import { buildModeState } from "./mode-state";
import type { Store } from "./store";

const WARNING_MS = 5000;
const savedTime = (time: number) => localTime(new Date(time)).slice(0, 16);

const taskOption = (task: any): TaskOption => ({
  id: task.id,
  name: task.name,
  trader: task.trader.name,
  faction: ["USEC", "BEAR"].includes(task.factionName) ? task.factionName : "",
});

/** Holds the running watcher, the quest details and the saved corrections. Emits "state" when any of them change. */
export class Tracker extends EventEmitter {
  #watcher: QuestWatcher | null = null;
  #logProblem = "";
  #warningTimer: NodeJS.Timeout | undefined;
  #tasks: Record<string, Map<string, any>> = {};
  #items: Partial<Record<Mode, IndexedItem[]>> = {};
  #mapData: Partial<Record<Mode, MapData>> = {};
  #dataProblem = "";
  #searching = false;
  #loading: Promise<void> | null = null;

  constructor(
    private readonly store: Store,
    private readonly cacheDir: string,
  ) {
    super();
  }

  state(): AppState {
    const watcher = this.#watcher;
    const mode = (name: Mode) => ({
      ...buildModeState(
        watcher?.all(name) ?? [],
        this.store.data.modes[name],
        (taskId) => findTask(this.#tasks, { mode: name, taskId }),
        (traderId) => [...(this.#tasks[name]?.values() ?? [])].find((task) => task.trader.id === traderId)?.trader,
      ),
      hasTasks: this.#tasks[name] !== undefined,
    });

    const notices = [this.#logProblem, this.#dataProblem];
    if (this.store.damagedCopy) {
      notices.push(`Your saved corrections could not be read, so they start empty. The old file was kept as ${this.store.damagedCopy}`);
    }
    const unsorted = watcher?.active("unknown").length ?? 0;
    if (unsorted) notices.push(`${unsorted} logged quest(s) are not shown, because the log does not say which game mode they belong to.`);

    const gameMode = MODES.find((name) => name === watcher?.currentMode) ?? null;
    const loaded = watcher?.currentMap;
    const maps = this.#mapData[gameMode ?? "regular"];
    const map = loaded && maps ? findMapByScene(maps, loaded.scene) : null;

    return {
      logsDir: this.store.data.logsDir,
      watching: watcher !== null,
      searching: this.#searching,
      gameMode,
      raid: loaded && map ? { map, time: loaded.time } : null,
      modes: { regular: mode("regular"), pve: mode("pve"), seasonal: mode("seasonal") },
      notices: notices.filter(Boolean),
    };
  }

  /** Uses the saved Logs folder, or looks for one when there is none or it has moved. */
  async start(): Promise<void> {
    if (hasSessions(this.store.data.logsDir) || !(await this.findLogs())) await this.startWatching();
  }

  async findLogs(): Promise<boolean> {
    this.#searching = true;
    this.#changed();
    const logsDir = await findLogsDir();
    this.#searching = false;
    if (logsDir) {
      this.store.update((data) => (data.logsDir = logsDir));
      await this.startWatching();
    } else this.#changed();
    return logsDir !== null;
  }

  /** Accepts the Logs folder itself or the game folder that contains it. */
  async useLogsDir(chosen: string): Promise<void> {
    const logsDir = [chosen, path.join(chosen, "Logs"), path.join(chosen, "build", "Logs")].find(hasSessions);
    if (!logsDir) {
      this.#logProblem = `No Tarkov logs found in ${chosen}. Choose the Logs folder inside your game folder.`;
      this.#changed();
      return;
    }
    this.store.update((data) => (data.logsDir = logsDir));
    await this.startWatching();
  }

  async startWatching(): Promise<void> {
    this.#watcher?.stop();
    this.#watcher?.removeAllListeners();
    this.#watcher = null;
    clearTimeout(this.#warningTimer);
    this.#logProblem = "";

    const { logsDir } = this.store.data;
    if (logsDir) {
      const watcher = new QuestWatcher(logsDir);
      watcher.on("warning", (error: Error) => this.#warn(error));
      try {
        await watcher.start();
        this.#watcher = watcher;
        watcher.on("change", () => this.#changed());
        watcher.on("mode", () => this.#changed());
        watcher.on("map", () => this.#changed());
      } catch (error) {
        watcher.stop();
        this.#logProblem = `Could not read the logs: ${(error as Error).message}`;
      }
    }
    this.#changed();
  }

  /** Loads quest and map details. A call during a load joins it. */
  loadTasks(): Promise<void> {
    return (this.#loading ??= this.#load().finally(() => (this.#loading = null)));
  }

  async #load(): Promise<void> {
    let savedAt = Infinity;
    let failure = "";
    await new Promise<void>((resolve) => {
      const loader = createLoader({ workerData: { cacheDir: this.cacheDir } });
      loader.on("message", (result: LoadResult) => {
        if ("error" in result) {
          failure = result.error;
          return;
        }
        this.#tasks[result.mode] = result.tasks;
        this.#items[result.mode] = result.items;
        this.#mapData[result.mode] = result.mapData;
        savedAt = Math.min(savedAt, result.savedAt);
        this.#changed();
      });
      loader.on("error", (error: Error) => (failure = error.message));
      loader.on("exit", () => resolve());
    });
    if (failure) this.#dataProblem = `Some quest details could not be loaded from tarkov.dev (${failure}).`;
    else if (savedAt < Infinity) this.#dataProblem = `tarkov.dev is not responding. Showing quest details saved on ${savedTime(savedAt)}.`;
    else this.#dataProblem = this.#spawnProblem();
    this.#changed();
  }

  #spawnProblem(): string {
    const data = Object.values(this.#mapData);
    if (data.some(({ spawnsKnown }) => !spawnsKnown)) return "tarkov.dev lists no loose item spawns right now, so the map cannot show them.";
    const from = Math.min(...data.map(({ spawnsFrom = Infinity }) => spawnsFrom));
    return from < Infinity ? `tarkov.dev lists no loose item spawns right now. Showing the ones saved on ${savedTime(from)}.` : "";
  }

  listTasks(mode: Mode): TaskOption[] {
    return [...(this.#tasks[mode]?.values() ?? [])].map(taskOption).sort((a, b) => a.name.localeCompare(b.name));
  }

  searchItems(mode: Mode, search: string): ItemSearch {
    const { quests, wipeDate } = this.store.data.modes[mode];
    const log = new Map((this.#watcher?.all(mode) ?? []).map((change) => [change.taskId, change]));
    const status = (id: string) => resolveQuest(log.get(id), quests[id], wipeDate)?.status ?? null;

    const { uses, unused } = findUses(this.#items[mode] ?? [], search);
    // Some seasonal quests are only listed under regular. See findTask.
    for (const [id, found] of findUses(this.#items.regular ?? [], search).uses) {
      if (!this.#tasks[mode]?.has(id) && status(id)) uses.set(id, found);
    }
    return {
      quests: [...uses]
        .map(([id, found]) => {
          const task = findTask(this.#tasks, { mode, taskId: id });
          const maps = new Map<string, Named>(task.objectives.flatMap((objective: any) => objective.maps).map((map: Named) => [map.id, map]));
          return {
            ...taskOption(task),
            traderImage: task.trader.imageLink ?? "",
            wikiLink: task.wikiLink ?? "",
            maps: [...maps.values()],
            status: status(id),
            uses: found,
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
      unused,
    };
  }

  getMapSpots(mode: Mode, mapId: string, itemIds: string[]): MapSpots | null {
    const data = this.#mapData[mode];
    return data ? findSpots(data, mapId, itemIds) : null;
  }

  getItemMaps(mode: Mode, itemIds: string[]): Named[] | null {
    const data = this.#mapData[mode];
    return data ? findItemMaps(data, itemIds) : null;
  }

  getItemInfo(mode: Mode, itemIds: string[]): ItemInfo {
    const data = this.#mapData[mode];
    return data ? findItemInfo(data, itemIds) : { pictures: {}, wikiLinks: {} };
  }

  async getWikiPage(mode: Mode, questId: string): Promise<string> {
    const link = findTask(this.#tasks, { mode, taskId: questId })?.wikiLink;
    if (!link) throw new Error("This quest has no wiki page");
    return getWikiPage(link, { cacheDir: this.cacheDir });
  }

  setWipeDate(mode: Mode, date: string): void {
    this.#save(() => (this.store.data.modes[mode].wipeDate = date));
  }

  setQuestStatus(mode: Mode, questId: string, status: ManualStatus | null): void {
    this.#save(() => {
      const { quests } = this.store.data.modes[mode];
      if (status) quests[questId] = { status, time: localTime() };
      else delete quests[questId];
    });
  }

  setObjectiveDone(mode: Mode, questId: string, objectiveId: string, done: boolean): void {
    this.#save(() => {
      const ticks = (this.store.data.modes[mode].objectives[questId] ??= {});
      if (done) ticks[objectiveId] = localTime();
      else delete ticks[objectiveId];
    });
  }

  /** Shows a read problem until the watcher, which retries every second, has been quiet for a while. */
  #warn(error: Error): void {
    clearTimeout(this.#warningTimer);
    this.#warningTimer = setTimeout(() => {
      this.#logProblem = "";
      this.#changed();
    }, WARNING_MS);
    const problem = `Could not read the logs: ${error.message}`;
    if (problem === this.#logProblem) return;
    this.#logProblem = problem;
    this.#changed();
  }

  setPacked(mode: Mode, entries: { id: string; count: number }[], packed: boolean): void {
    this.#save(() => {
      const saved = this.store.data.modes[mode].packed;
      for (const { id, count } of entries) {
        if (packed) saved[id] = { count, time: localTime() };
        else delete saved[id];
      }
    });
  }

  #save(change: () => void): void {
    this.store.update(change);
    this.#changed();
  }

  #changed(): void {
    this.emit("state", this.state());
  }
}

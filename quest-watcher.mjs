#!/usr/bin/env node
// Live Escape from Tarkov quest watcher. Read-only: it only reads the game's log files.
// Usage: node quest-watcher.mjs ["<path to Logs folder>"] [--since=YYYY-MM-DD]
// Needs Node 20+. No packages needed to run it.

import { EventEmitter } from "node:events";
import { existsSync, realpathSync } from "node:fs";
import { open, readdir } from "node:fs/promises";
import path from "node:path";
import { StringDecoder } from "node:string_decoder";
import { fileURLToPath } from "node:url";
import { getData } from "./tarkov-api.mjs";

/** @typedef {"regular" | "pve" | "seasonal" | "unknown"} Mode */
/** @typedef {"started" | "failed" | "finished"} QuestStatus */
/** @typedef {{ kind: "mode", time: string, mode: Mode }} ModeEvent */
/** The game started loading a map. The scene is its file, for example "maps/customs_preset.bundle". */
/** @typedef {{ kind: "map", time: string, scene: string }} MapEvent */
/** @typedef {{ kind: "quest", time: string, taskId: string, traderId: string, status: QuestStatus }} QuestEvent */
/** @typedef {{ taskId: string, traderId: string, status: QuestStatus, mode: Mode, time: string }} QuestChange */

const POLL_MS = 1000;
const HEADER = /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3})[^|]*\|(.*)$/;
const LOG_FILE = /(application|notifications)(_\d+)?\.log$/i;
/** @type {Record<number, QuestStatus>} */
const QUEST_STATUS = { 10: "started", 11: "failed", 12: "finished" };
/** @type {Record<string, Mode>} */
const MODES = { pve: "pve", regular: "regular", pvp: "regular", pvpseason: "seasonal", seasonal: "seasonal", szn: "seasonal" };

/** Turns raw log text into events. Entries may be split across any number of push() calls. */
export class LogParser {
  #partialLine = "";
  /** @type {{ time: string, json: string[] } | null} */
  #pending = null;

  /** @param {string} text @returns {(ModeEvent | MapEvent | QuestEvent)[]} */
  push(text) {
    const lines = (this.#partialLine + text).split(/\r?\n/);
    this.#partialLine = lines.pop() ?? "";
    return lines.flatMap((line) => this.#line(line) ?? []);
  }

  /** @param {string} line @returns {ModeEvent | MapEvent | QuestEvent | null} */
  #line(line) {
    const header = HEADER.exec(line.replace(/^\uFEFF/, ""));
    if (header) {
      const [, time, message] = header;
      this.#pending = message.includes("Got notification | ChatMessageReceived") ? { time, json: [] } : null;
      const map = /scene preset path:(\S+)/.exec(message);
      if (map) return { kind: "map", time, scene: map[1] };
      const mode = /Session mode: ([^\s|]+)/.exec(message);
      return mode ? { kind: "mode", time, mode: MODES[mode[1].toLowerCase()] ?? "unknown" } : null;
    }
    if (!this.#pending) return null;
    if (this.#pending.json.length === 0 && !line.startsWith("{")) return null;

    this.#pending.json.push(line);
    const complete = line.startsWith("}") || (line.startsWith("{") && line.trimEnd().endsWith("}"));
    if (!complete) return null;

    const { time, json } = this.#pending;
    this.#pending = null;
    return parseQuestMessage(time, json.join("\n"));
  }
}

/** @param {string} time @param {string} json @returns {QuestEvent | null} */
function parseQuestMessage(time, json) {
  let message, dialogId;
  try {
    ({ message, dialogId } = JSON.parse(json) ?? {});
  } catch {
    return null; // One malformed entry must not stop the watcher.
  }
  const status = QUEST_STATUS[message?.type];
  const taskId = typeof message?.templateId === "string" ? message.templateId.split(" ")[0] : "";
  // The chat a quest message arrives in is the one with the trader who gave it.
  return status && taskId ? { kind: "quest", time, taskId, traderId: String(dialogId ?? ""), status } : null;
}

/** Reads whatever has been appended to one file since the last call. */
class LogTail {
  #offset = 0;
  #decoder = new StringDecoder("utf8");
  #parser = new LogParser();

  /** @param {string} file */
  constructor(file) {
    this.file = file;
  }

  async read() {
    const handle = await open(this.file, "r");
    try {
      const { size } = await handle.stat();
      if (size <= this.#offset) return [];
      const buffer = Buffer.alloc(size - this.#offset);
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, this.#offset);
      this.#offset += bytesRead;
      return this.#parser.push(this.#decoder.write(buffer.subarray(0, bytesRead)));
    } finally {
      await handle.close();
    }
  }
}

/**
 * Emits "change" (QuestChange) for each live quest update, "mode" (Mode) when the game changes mode,
 * "map" (MapEvent) when it starts loading a map, and "warning" (Error) for read problems.
 * PvP, PvE and seasonal quests are tracked separately.
 */
export class QuestWatcher extends EventEmitter {
  /** @type {Map<string, { mode: Mode, tails: Map<string, LogTail> }>} */
  #sessions = new Map();
  /** @type {Map<Mode, Map<string, QuestChange>>} */
  #quests = new Map();
  /** @type {NodeJS.Timeout | undefined} */
  #timer;
  #stopped = false;
  /** The mode the game was last seen in. @type {Mode} */
  currentMode = "unknown";
  /** The map the game loaded last. @type {MapEvent | null} */
  currentMap = null;

  /** @param {string} logsDir @param {{ since?: string, pollMs?: number }} [options] */
  constructor(logsDir, { since = "", pollMs = POLL_MS } = {}) {
    super();
    this.logsDir = logsDir;
    this.since = since;
    this.pollMs = pollMs;
  }

  /** Replays existing logs silently, then watches for changes. */
  async start() {
    for (const folder of await this.#sessionFolders()) await this.#readSession(folder);
    this.#schedule();
  }

  stop() {
    this.#stopped = true;
    clearTimeout(this.#timer);
  }

  /** @param {Mode} mode @returns {QuestChange[]} */
  active(mode) {
    return [...(this.#quests.get(mode)?.values() ?? [])].filter((quest) => quest.status === "started");
  }

  /** Latest logged status of every quest, whatever that status is. @param {Mode} mode @returns {QuestChange[]} */
  all(mode) {
    return [...(this.#quests.get(mode)?.values() ?? [])];
  }

  modes() {
    return [...this.#quests.keys()];
  }

  // Polling, because Windows can delay change notifications while the game holds the file open.
  #schedule() {
    if (this.#stopped) return;
    this.#timer = setTimeout(async () => {
      try {
        // The newest folder is the running game; the one before catches its last writes after a restart.
        for (const folder of (await this.#sessionFolders()).slice(-2)) {
          for (const change of await this.#readSession(folder)) this.emit("change", change);
        }
      } catch (error) {
        this.emit("warning", error);
      }
      this.#schedule();
    }, this.pollMs);
  }

  async #sessionFolders() {
    const entries = await readdir(this.logsDir, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory() && entry.name.startsWith("log_"))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  }

  /** @param {string} folder */
  async #readSession(folder) {
    const session = this.#sessions.get(folder) ?? { mode: /** @type {Mode} */ ("unknown"), tails: new Map() };
    this.#sessions.set(folder, session);

    const dir = path.join(this.logsDir, folder);
    const events = [];
    for (const name of (await readdir(dir)).filter((file) => LOG_FILE.test(file)).sort()) {
      const tail = session.tails.get(name) ?? new LogTail(path.join(dir, name));
      session.tails.set(name, tail);
      try {
        events.push(...(await tail.read()));
      } catch (error) {
        this.emit("warning", error); // Retried from the same offset on the next poll.
      }
    }

    // Mode and quest events live in different files, so order them before applying.
    events.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
    const changes = [];
    for (const event of events) {
      if (event.kind === "mode") {
        session.mode = event.mode;
        if (this.currentMode !== event.mode) this.emit("mode", (this.currentMode = event.mode));
      } else if (event.kind === "map") this.emit("map", (this.currentMap = event));
      else if (event.time >= this.since) changes.push(...this.#apply(event, session.mode));
    }
    return changes;
  }

  /** @param {QuestEvent} event @param {Mode} mode @returns {QuestChange[]} */
  #apply({ taskId, traderId, status, time }, mode) {
    const quests = this.#quests.get(mode) ?? new Map();
    this.#quests.set(mode, quests);
    const known = quests.get(taskId);
    // A later repeat still counts: it can override a manual correction made in between.
    if (known?.status === status && known.time >= time) return [];
    const change = { taskId, traderId, status, mode, time };
    quests.set(taskId, change);
    return [change];
  }
}

// ---------------------------------------------------------------------------
// Quest details from tarkov.dev
// ---------------------------------------------------------------------------

/**
 * Tasks with their references resolved to English names.
 * @param {import("./tarkov-api.mjs").GameMode} gameMode
 * @param {import("./tarkov-api.mjs").ApiOptions} options
 * @returns {Promise<Map<string, any>>}
 */
export async function fetchTasks(gameMode, options) {
  const names = ["tasks", "items", "maps", "traders"];
  const [base, english] = await Promise.all([
    Promise.all(names.map((name) => getData(`${gameMode}/${name}`, options))),
    Promise.all(names.map((name) => getData(`${gameMode}/${name}_en`, options))),
  ]);
  const [{ tasks, questItems }, { items }, { maps }, traders] = base;
  const [taskText, itemText, mapText, traderText] = english;

  // Names in the base data are lookup keys into the matching _en file.
  /** @param {any} source @param {any} text @returns {(id: string) => { id: string, name: string }} */
  const named = (source, text) => (id) => ({ id, name: text[source[id]?.name] ?? id });
  const item = named(items, itemText);
  const map = named(maps, mapText);
  const trader = named(traders, traderText);
  const questItem = named(questItems, taskText);

  return new Map(
    Object.values(tasks).map((/** @type {any} */ task) => [
      task.id,
      {
        ...task,
        name: taskText[task.name] ?? task.id,
        trader: { ...trader(task.trader), imageLink: traders[task.trader]?.imageLink },
        traderRequirements: (task.traderRequirements ?? []).map((/** @type {any} */ need) => ({ ...need, trader: trader(need.trader) })),
        objectives: task.objectives.map((/** @type {any} */ objective) => ({
          ...objective,
          description: taskText[objective.description] ?? "",
          maps: (objective.maps ?? []).map(map),
          // "useItem" and "buildWeapon" objectives keep their items in fields of their own.
          items: (objective.items ?? objective.useAny ?? (objective.item ? [objective.item] : [])).map(item),
          questItem: objective.questItem ? questItem(objective.questItem) : undefined,
          requiredKeys: (objective.requiredKeys ?? []).map((/** @type {string[]} */ keys) => keys.map(item)),
          markerItem: objective.markerItem ? item(objective.markerItem) : undefined,
        })),
      },
    ]),
  );
}

/**
 * Details for a quest in its own mode. Some seasonal quests are only listed under regular.
 * @param {Record<string, Map<string, any>>} tasks
 * @param {{ mode: Mode, taskId: string }} quest
 */
export function findTask(tasks, { mode, taskId }) {
  return tasks[mode]?.get(taskId) ?? tasks.regular?.get(taskId);
}

/** What to carry into the raid for a task. @param {any} task @returns {string[]} */
export function thingsToBring(task) {
  const things = new Set();
  /** @type {Map<string, number>} */
  const markers = new Map();
  for (const objective of task.objectives) {
    const suffix = objective.optional ? " (optional)" : "";
    // Each inner list holds alternatives: any one of those keys works.
    for (const keys of objective.requiredKeys ?? []) {
      things.add(`Key: ${keys.map((/** @type {any} */ key) => key.name).join(" or ")}${suffix}`);
    }
    if (objective.markerItem) {
      const label = `${objective.markerItem.name}${suffix}`;
      markers.set(label, (markers.get(label) ?? 0) + 1);
    }
    if (objective.type === "plantItem") {
      const names = objective.items.map((/** @type {any} */ item) => item.name);
      const shown = names.slice(0, 3).join(" or ") + (names.length > 3 ? ` or ${names.length - 3} others` : "");
      things.add(`${objective.count}x ${shown}${objective.foundInRaid ? " (found in raid)" : ""}${suffix}`);
    }
  }
  return [...things, ...[...markers].map(([name, count]) => `${count}x ${name}`)];
}

// ---------------------------------------------------------------------------
// Command line
// ---------------------------------------------------------------------------

export const DEFAULT_LOG_DIRS = ["C:", "D:", "E:"].flatMap((drive) =>
  [
    "Battlestate Games\\Escape from Tarkov",
    "Battlestate Games\\EFT",
    "Program Files (x86)\\Steam\\steamapps\\common\\Escape from Tarkov",
    "SteamLibrary\\steamapps\\common\\Escape from Tarkov",
  ].flatMap((dir) => [`${drive}\\${dir}\\Logs`, `${drive}\\${dir}\\build\\Logs`]),
);

/** @param {any} task @param {string} taskId */
function describe(task, taskId) {
  if (!task) return `Quest ${taskId} (no details found; dailies and weeklies are not listed on tarkov.dev)`;
  const maps = new Set(task.objectives.flatMap((/** @type {any} */ o) => o.maps.map((/** @type {any} */ m) => m.name)));
  return `${task.name} - ${task.trader.name}${maps.size ? ` [${[...maps].join(", ")}]` : ""}`;
}

/** @param {any} task */
function printBringList(task) {
  if (task) for (const thing of thingsToBring(task)) console.log(`      bring: ${thing}`);
}

async function main() {
  const args = process.argv.slice(2);
  const logsDir = args.find((arg) => !arg.startsWith("--")) ?? DEFAULT_LOG_DIRS.find((dir) => existsSync(dir));
  const since = args.find((arg) => arg.startsWith("--since="))?.slice("--since=".length) ?? "";
  if (since && !/^\d{4}-\d{2}-\d{2}$/.test(since)) throw new Error("--since must look like 2026-11-15");
  if (!logsDir || !existsSync(logsDir)) {
    throw new Error('Logs folder not found. Pass it in: node quest-watcher.mjs "D:\\Games\\EFT\\Logs"');
  }

  /** @type {Record<string, Map<string, any>>} */
  const tasks = { regular: new Map(), pve: new Map(), seasonal: new Map() };
  const cacheDir = path.join(path.dirname(fileURLToPath(import.meta.url)), ".cache");
  for (const mode of /** @type {const} */ (["regular", "pve", "seasonal"])) {
    try {
      tasks[mode] = await fetchTasks(mode === "seasonal" ? "pvp-season" : mode, { cacheDir });
    } catch (error) {
      console.warn(`Quest details unavailable for ${mode}, showing IDs only: ${/** @type {Error} */ (error).message}`);
    }
  }
  /** @param {QuestChange} quest */
  const lookup = (quest) => findTask(tasks, quest);

  const watcher = new QuestWatcher(logsDir, { since });
  watcher.on("warning", (error) => console.warn(`Warning: ${error.message}`));
  watcher.on("change", (quest) => {
    const task = lookup(quest);
    console.log(`[${quest.time.slice(11, 19)}] ${quest.mode} ${quest.status.toUpperCase()}: ${describe(task, quest.taskId)}`);
    if (quest.status === "started") printBringList(task);
  });
  await watcher.start();

  for (const mode of watcher.modes()) {
    const active = watcher.active(mode);
    console.log(`\n${mode}: ${active.length} active quest(s) found in your logs`);
    for (const quest of active) {
      console.log(`  - ${describe(lookup(quest), quest.taskId)}`);
      printBringList(lookup(quest));
    }
  }
  console.log(`\nWatching ${logsDir}\nAccept or hand in a quest in game. Ctrl+C to stop.\n`);
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

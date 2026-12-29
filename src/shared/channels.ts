import type { TrackerApi } from "./types";

/** One channel per request. The state channel is the only one the main process sends on. */
export const CHANNELS = {
  getState: "tracker:get-state",
  chooseLogsDir: "tracker:choose-logs-dir",
  findLogsDir: "tracker:find-logs-dir",
  setWipeDate: "tracker:set-wipe-date",
  setQuestStatus: "tracker:set-quest-status",
  setObjectiveDone: "tracker:set-objective-done",
  setPacked: "tracker:set-packed",
  getMapSpots: "tracker:get-map-spots",
  getItemMaps: "tracker:get-item-maps",
  getWikiPage: "tracker:get-wiki-page",
  listTasks: "tracker:list-tasks",
  retryData: "tracker:retry-data",
} as const satisfies Record<Exclude<keyof TrackerApi, "onState">, string>;

export const STATE_CHANNEL = "tracker:state";

import type { TrackerApi } from "./types";

/** One channel per request. The main process sends only on the state and update channels. */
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
  getItemInfo: "tracker:get-item-info",
  getWikiPage: "tracker:get-wiki-page",
  listTasks: "tracker:list-tasks",
  searchItems: "tracker:search-items",
  retryData: "tracker:retry-data",
  getUpdate: "tracker:get-update",
  checkForUpdate: "tracker:check-for-update",
  installUpdate: "tracker:install-update",
  setAppIcon: "tracker:set-app-icon",
} as const satisfies Record<Exclude<keyof TrackerApi, "onState" | "onUpdate">, string>;

export const STATE_CHANNEL = "tracker:state";
export const UPDATE_CHANNEL = "tracker:update";

import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";
import { CHANNELS, STATE_CHANNEL } from "../shared/channels";
import type { AppState, TrackerApi } from "../shared/types";

const api: TrackerApi = {
  getState: () => ipcRenderer.invoke(CHANNELS.getState),
  onState: (listener) => {
    const handler = (_event: IpcRendererEvent, state: AppState) => listener(state);
    ipcRenderer.on(STATE_CHANNEL, handler);
    return () => ipcRenderer.off(STATE_CHANNEL, handler);
  },
  chooseLogsDir: () => ipcRenderer.invoke(CHANNELS.chooseLogsDir),
  findLogsDir: () => ipcRenderer.invoke(CHANNELS.findLogsDir),
  setWipeDate: (mode, date) => ipcRenderer.invoke(CHANNELS.setWipeDate, mode, date),
  setQuestStatus: (mode, questId, status) => ipcRenderer.invoke(CHANNELS.setQuestStatus, mode, questId, status),
  setObjectiveDone: (mode, questId, objectiveId, done) => ipcRenderer.invoke(CHANNELS.setObjectiveDone, mode, questId, objectiveId, done),
  setPacked: (mode, entries, packed) => ipcRenderer.invoke(CHANNELS.setPacked, mode, entries, packed),
  getMapSpots: (mode, mapId, itemIds) => ipcRenderer.invoke(CHANNELS.getMapSpots, mode, mapId, itemIds),
  getItemMaps: (mode, itemIds) => ipcRenderer.invoke(CHANNELS.getItemMaps, mode, itemIds),
  getWikiPage: (mode, questId) => ipcRenderer.invoke(CHANNELS.getWikiPage, mode, questId),
  listTasks: (mode) => ipcRenderer.invoke(CHANNELS.listTasks, mode),
  retryData: () => ipcRenderer.invoke(CHANNELS.retryData),
};

contextBridge.exposeInMainWorld("tracker", api);

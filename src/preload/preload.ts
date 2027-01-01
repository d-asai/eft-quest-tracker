import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";
import { CHANNELS, STATE_CHANNEL, UPDATE_CHANNEL } from "../shared/channels";
import type { TrackerApi } from "../shared/types";

function listen<T>(channel: string, listener: (value: T) => void): () => void {
  const handler = (_event: IpcRendererEvent, value: T) => listener(value);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.off(channel, handler);
}

const api: TrackerApi = {
  getState: () => ipcRenderer.invoke(CHANNELS.getState),
  onState: (listener) => listen(STATE_CHANNEL, listener),
  chooseLogsDir: () => ipcRenderer.invoke(CHANNELS.chooseLogsDir),
  findLogsDir: () => ipcRenderer.invoke(CHANNELS.findLogsDir),
  setWipeDate: (mode, date) => ipcRenderer.invoke(CHANNELS.setWipeDate, mode, date),
  setQuestStatus: (mode, questId, status) => ipcRenderer.invoke(CHANNELS.setQuestStatus, mode, questId, status),
  setObjectiveDone: (mode, questId, objectiveId, done) => ipcRenderer.invoke(CHANNELS.setObjectiveDone, mode, questId, objectiveId, done),
  setPacked: (mode, entries, packed) => ipcRenderer.invoke(CHANNELS.setPacked, mode, entries, packed),
  getMapSpots: (mode, mapId, itemIds) => ipcRenderer.invoke(CHANNELS.getMapSpots, mode, mapId, itemIds),
  getItemMaps: (mode, itemIds) => ipcRenderer.invoke(CHANNELS.getItemMaps, mode, itemIds),
  getItemInfo: (mode, itemIds) => ipcRenderer.invoke(CHANNELS.getItemInfo, mode, itemIds),
  getWikiPage: (mode, questId) => ipcRenderer.invoke(CHANNELS.getWikiPage, mode, questId),
  listTasks: (mode) => ipcRenderer.invoke(CHANNELS.listTasks, mode),
  searchItems: (mode, search) => ipcRenderer.invoke(CHANNELS.searchItems, mode, search),
  retryData: () => ipcRenderer.invoke(CHANNELS.retryData),
  getUpdate: () => ipcRenderer.invoke(CHANNELS.getUpdate),
  onUpdate: (listener) => listen(UPDATE_CHANNEL, listener),
  checkForUpdate: () => ipcRenderer.invoke(CHANNELS.checkForUpdate),
  installUpdate: () => ipcRenderer.invoke(CHANNELS.installUpdate),
  setAppIcon: (pngs) => ipcRenderer.invoke(CHANNELS.setAppIcon, pngs),
};

contextBridge.exposeInMainWorld("tracker", api);

import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { app, BrowserWindow, dialog, ipcMain, session, shell } from "electron";
import electronUpdater from "electron-updater";
import { CHANNELS, STATE_CHANNEL, UPDATE_CHANNEL } from "../shared/channels";
import { removeOldIcons, savedIcon, saveIcon, setShortcutIcons, shortcutDirs } from "./app-icon";
import { Store } from "./store";
import { Tracker } from "./tracker";
import { Updates } from "./updates";
import { asEntries, asIconPictures, asId, asManualStatus, asIds, asMode, asSearch, asWipeDate, isAllowedLink } from "./validate";

const outDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const page = path.join(outDir, "renderer", "index.html");
const REFRESH_MS = 60 * 60 * 1000;

let window: BrowserWindow | null = null;

function createWindow(): void {
  window = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 760,
    minHeight: 480,
    backgroundColor: "#0e0e10",
    autoHideMenuBar: true,
    icon: savedIcon(app.getPath("userData")),
    // The page draws the title bar. Windows still draws the buttons, so snapping and maximising work as usual.
    titleBarStyle: "hidden",
    titleBarOverlay: { color: "#00000000", symbolColor: "#a0a0a6", height: 38 },
    webPreferences: {
      preload: path.join(outDir, "preload", "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  window.on("closed", () => (window = null));
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedLink(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  void window.loadFile(page);
}

/** Registers a request handler that only answers our own page. */
function handle(channel: string, action: (...args: unknown[]) => unknown): void {
  ipcMain.handle(channel, (event, ...args) => {
    if (event.senderFrame?.url.split("#")[0] !== pathToFileURL(page).href) throw new Error("Unexpected sender");
    return action(...args);
  });
}

function start(): void {
  const userData = app.getPath("userData");
  const tracker = new Tracker(new Store(path.join(userData, "corrections.json")), path.join(userData, "tarkov-dev-cache"));
  tracker.on("state", (state) => window?.webContents.send(STATE_CHANNEL, state));
  const { autoUpdater } = electronUpdater;
  autoUpdater.logger = null;
  const updates = new Updates(autoUpdater, (state) => window?.webContents.send(UPDATE_CHANNEL, state));
  const checkForUpdate = async () => {
    if (app.isPackaged) await updates.check();
  };

  handle(CHANNELS.getState, () => tracker.state());
  handle(CHANNELS.listTasks, (mode) => tracker.listTasks(asMode(mode)));
  handle(CHANNELS.searchItems, (mode, search) => tracker.searchItems(asMode(mode), asSearch(search)));
  handle(CHANNELS.getMapSpots, (mode, mapId, itemIds) => tracker.getMapSpots(asMode(mode), asId(mapId), asIds(itemIds)));
  handle(CHANNELS.getItemMaps, (mode, itemIds) => tracker.getItemMaps(asMode(mode), asIds(itemIds)));
  handle(CHANNELS.getItemInfo, (mode, itemIds) => tracker.getItemInfo(asMode(mode), asIds(itemIds)));
  handle(CHANNELS.getWikiPage, (mode, id) => tracker.getWikiPage(asMode(mode), asId(id)));
  handle(CHANNELS.retryData, () => tracker.loadTasks());
  handle(CHANNELS.getUpdate, () => updates.state);
  handle(CHANNELS.checkForUpdate, checkForUpdate);
  handle(CHANNELS.installUpdate, () => updates.install());
  handle(CHANNELS.setAppIcon, (pngs) => {
    const icon = saveIcon(userData, asIconPictures(pngs));
    window?.setIcon(icon);
    if (app.isPackaged) setShortcutIcons(shortcutDirs(), icon);
    removeOldIcons(icon);
  });
  handle(CHANNELS.setWipeDate, (mode, date) => tracker.setWipeDate(asMode(mode), asWipeDate(date)));
  handle(CHANNELS.setQuestStatus, (mode, id, status) => tracker.setQuestStatus(asMode(mode), asId(id), asManualStatus(status)));
  handle(CHANNELS.setObjectiveDone, (mode, id, objective, done) => tracker.setObjectiveDone(asMode(mode), asId(id), asId(objective), done === true));
  handle(CHANNELS.setPacked, (mode, entries, packed) => tracker.setPacked(asMode(mode), asEntries(entries), packed === true));
  handle(CHANNELS.findLogsDir, () => tracker.findLogs());
  handle(CHANNELS.chooseLogsDir, async () => {
    if (!window) return;
    const { filePaths } = await dialog.showOpenDialog(window, {
      title: "Choose the Tarkov Logs folder",
      properties: ["openDirectory"],
    });
    if (filePaths[0]) await tracker.useLogsDir(filePaths[0]);
  });

  session.defaultSession.setPermissionRequestHandler((_contents, _permission, allow) => allow(false));
  createWindow();
  void tracker.start();
  void tracker.loadTasks();
  void checkForUpdate();
  setInterval(() => {
    void tracker.loadTasks(); // Served from the disk cache until it is 12 hours old.
    void checkForUpdate();
  }, REFRESH_MS);
}

// Two copies would overwrite each other's saved corrections.
if (app.requestSingleInstanceLock()) {
  app.on("second-instance", () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.on("window-all-closed", () => app.quit());
  void app.whenReady().then(start);
} else {
  app.quit();
}

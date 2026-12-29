import { execFile } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { DEFAULT_LOG_DIRS } from "../../quest-watcher.mjs";

const UNINSTALL = "Microsoft\\Windows\\CurrentVersion\\Uninstall\\EscapeFromTarkov";

/** The Logs folder of the installed game, or null. Only reads install records that Windows and Steam keep. */
export async function findLogsDir(): Promise<string | null> {
  const [game, game64, steam] = await Promise.all([
    readRegistry(`HKLM\\SOFTWARE\\WOW6432Node\\${UNINSTALL}`, "InstallLocation"),
    readRegistry(`HKLM\\SOFTWARE\\${UNINSTALL}`, "InstallLocation"),
    readRegistry("HKCU\\Software\\Valve\\Steam", "SteamPath"),
  ]);
  const games = [game, game64, ...steamLibraries(steam).map((library) => path.join(library, "steamapps", "common", "Escape from Tarkov"))];
  return newestLogs([...games.filter(Boolean).flatMap(logsDirs), ...DEFAULT_LOG_DIRS]);
}

/** Where a game folder keeps its logs. The Steam version has them under "build". */
export const logsDirs = (gameDir: string) => [path.join(gameDir, "Logs"), path.join(gameDir, "build", "Logs")];

/** The folder with the most recent game session, in case there are two installs. */
export function newestLogs(dirs: string[]): string | null {
  const newest = (dir: string) => sessions(dir).sort().at(-1) ?? "";
  const found = dirs.filter(hasSessions).sort((a, b) => (newest(a) < newest(b) ? 1 : -1));
  return found[0] ?? null;
}

export const hasSessions = (dir: string) => sessions(dir).length > 0;

function sessions(dir: string): string[] {
  try {
    return dir ? readdirSync(dir).filter((name) => name.startsWith("log_")) : [];
  } catch {
    return []; // Missing or not readable, so not a folder we can use.
  }
}

/** Every folder Steam installs games in. */
export function steamLibraries(steamDir: string): string[] {
  try {
    const list = readFileSync(path.join(steamDir, "steamapps", "libraryfolders.vdf"), "utf8");
    return [...list.matchAll(/"path"\s+"([^"]+)"/g)].map((match) => match[1]!.replaceAll("\\\\", "\\"));
  } catch {
    return [];
  }
}

async function readRegistry(key: string, value: string): Promise<string> {
  try {
    const reg = path.join(process.env.windir ?? "C:\\Windows", "System32", "reg.exe");
    const { stdout } = await promisify(execFile)(reg, ["query", key, "/v", value], { windowsHide: true, timeout: 5000 });
    return /REG_SZ\s+(.+)/.exec(stdout)?.[1]?.trim() ?? "";
  } catch {
    return ""; // No such key: not installed this way.
  }
}

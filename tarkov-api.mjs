// Cached access to the tarkov.dev JSON API (https://json.tarkov.dev/endpoints).

import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";

/** @typedef {"regular" | "pve" | "pvp-season"} GameMode */
/**
 * onStale is called when the API is down and an older copy is used instead.
 * @typedef {{ cacheDir: string, fetch?: typeof fetch, now?: () => number, onStale?: (savedAt: number) => void }} ApiOptions
 */

const BASE_URL = "https://json.tarkov.dev";
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

/**
 * Returns the `data` of one endpoint. Uses the disk copy for 12 hours, and an older copy if the API is down.
 * @param {string} endpoint for example "regular/tasks_en"
 * @param {ApiOptions} options
 * @returns {Promise<any>}
 */
export async function getData(endpoint, { cacheDir, fetch = globalThis.fetch, now = Date.now, onStale }) {
  const file = path.join(cacheDir, `${endpoint.replaceAll("/", "_")}.json`);
  const cached = await readCache(file);
  if (cached && now() - cached.savedAt < MAX_AGE_MS) return cached.data;

  try {
    const response = await fetch(`${BASE_URL}/${endpoint}`, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(`tarkov.dev returned HTTP ${response.status} for ${endpoint}`);
    const body = await response.json();
    if (!body?.data) throw new Error(`tarkov.dev returned no data for ${endpoint}`);
    await writeCache(file, JSON.stringify(body));
    return body.data;
  } catch (error) {
    if (!cached) throw error;
    onStale?.(cached.savedAt);
    return cached.data;
  }
}

/** @param {string} file */
async function readCache(file) {
  try {
    const { data } = JSON.parse(await readFile(file, "utf8"));
    return data ? { data, savedAt: (await stat(file)).mtimeMs } : null;
  } catch {
    return null; // Missing or damaged: fetch it again.
  }
}

/** Written to a temporary name first, so a crash cannot leave half a file. @param {string} file @param {string} text */
async function writeCache(file, text) {
  try {
    await mkdir(path.dirname(file), { recursive: true });
    const temporary = `${file}.${process.pid}.tmp`;
    await writeFile(temporary, text);
    await rename(temporary, file);
  } catch {
    // The data is still usable without a cache.
  }
}

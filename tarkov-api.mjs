// Cached access to the tarkov.dev JSON API (https://json.tarkov.dev/endpoints) and the Escape from Tarkov Wiki.

import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";

/** @typedef {"regular" | "pve" | "pvp-season"} GameMode */
/**
 * onStale is called when the API is down and an older copy is used instead.
 * @typedef {{ cacheDir: string, fetch?: typeof fetch, now?: () => number, onStale?: (savedAt: number) => void }} ApiOptions
 */

const BASE_URL = "https://json.tarkov.dev";
const WIKI_URL = "https://escapefromtarkov.fandom.com";
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

/**
 * Returns the `data` of one endpoint. Uses the disk copy for 12 hours, and an older copy if the API is down.
 * @param {string} endpoint for example "regular/tasks_en"
 * @param {ApiOptions} options
 * @returns {Promise<any>}
 */
export function getData(endpoint, options) {
  return getCached(endpoint.replaceAll("/", "_"), `${BASE_URL}/${endpoint}`, (body) => body?.data, options);
}

/**
 * Returns the HTML of a wiki page, cached the same way.
 * @param {string} link for example "https://escapefromtarkov.fandom.com/wiki/Debut"
 * @param {ApiOptions} options
 * @returns {Promise<string>}
 */
export function getWikiPage(link, options) {
  const { origin, pathname } = new URL(link);
  if (origin !== WIKI_URL || !pathname.startsWith("/wiki/")) throw new Error(`Not a wiki page: ${link}`);
  const page = decodeURIComponent(pathname.slice("/wiki/".length));
  const query = new URLSearchParams({
    action: "parse",
    page,
    prop: "text",
    redirects: "1",
    disableeditsection: "1",
    disabletoc: "1",
    format: "json",
    formatversion: "2",
  });
  return getCached(`wiki_${encodeURIComponent(page).replaceAll("*", "%2A")}`, `${WIKI_URL}/api.php?${query}`, (body) => body?.parse?.text, options);
}

/**
 * @param {string} name of the cache file
 * @param {string} url
 * @param {(body: any) => any} pick takes the wanted part out of the answer
 * @param {ApiOptions} options
 */
async function getCached(name, url, pick, { cacheDir, fetch = globalThis.fetch, now = Date.now, onStale }) {
  const file = path.join(cacheDir, `${name}.json`);
  const cached = await readCache(file);
  if (cached && now() - cached.savedAt < MAX_AGE_MS) return cached.data;

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
    const data = pick(await response.json());
    if (!data) throw new Error(`No data for ${url}`);
    await writeCache(file, JSON.stringify({ data }));
    return data;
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

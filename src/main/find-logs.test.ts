import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, onTestFinished, test } from "vitest";
import { logsDirs, newestLogs, steamLibraries } from "./find-logs";

function setup() {
  const dir = mkdtempSync(path.join(tmpdir(), "eft-find-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("picks the install that was played last and skips folders without logs", () => {
  const dir = setup();
  const old = path.join(dir, "old");
  const steam = path.join(dir, "steam");
  mkdirSync(path.join(old, "Logs", "log_2026.01.05_10-00-00_1.0"), { recursive: true });
  mkdirSync(path.join(steam, "build", "Logs", "log_2026.12.20_10-00-00_1.0"), { recursive: true });
  mkdirSync(path.join(dir, "empty", "Logs"), { recursive: true });
  const dirs = [old, steam, path.join(dir, "empty"), path.join(dir, "missing")].flatMap(logsDirs);
  expect(newestLogs(dirs)).toBe(path.join(steam, "build", "Logs"));
  expect(newestLogs([path.join(dir, "empty", "Logs")])).toBeNull();
});

test("reads every Steam library folder", () => {
  const dir = setup();
  mkdirSync(path.join(dir, "steamapps"));
  writeFileSync(path.join(dir, "steamapps", "libraryfolders.vdf"), '"libraryfolders"\n{\n\t"0"\n\t{\n\t\t"path"\t\t"C:\\\\Steam"\n\t}\n\t"1"\n\t{\n\t\t"path"\t\t"D:\\\\Steam games"\n\t}\n}\n');
  expect(steamLibraries(dir)).toEqual(["C:\\Steam", "D:\\Steam games"]);
  expect(steamLibraries("")).toEqual([]);
});

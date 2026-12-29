import { expect, test, vi } from "vitest";
import type { UpdateState } from "../shared/types";
import { Updates } from "./updates";

function setup(check: () => Promise<any>) {
  const seen: UpdateState[] = [];
  const updater = { checkForUpdates: vi.fn(check), quitAndInstall: vi.fn() };
  return { seen, updater, updates: new Updates(updater, (state) => seen.push(state)) };
}

test("downloads a newer version, and installs it only when asked", async () => {
  const { seen, updater, updates } = setup(async () => ({ isUpdateAvailable: true, updateInfo: { version: "9.0.0" }, downloadPromise: Promise.resolve() }));
  updates.install();
  await updates.check();
  expect(seen).toEqual([{ status: "checking" }, { status: "downloading", version: "9.0.0" }, { status: "ready", version: "9.0.0" }]);
  expect(updater.quitAndInstall).not.toHaveBeenCalled();
  await updates.check();
  expect(updater.checkForUpdates).toHaveBeenCalledTimes(1);
  updates.install();
  expect(updater.quitAndInstall).toHaveBeenCalledOnce();
});

test("says when this is the latest version", async () => {
  const { updates } = setup(async () => ({ isUpdateAvailable: false, updateInfo: { version: "1.0.0" } }));
  await updates.check();
  expect(updates.state).toEqual({ status: "latest" });
});

test.each([
  ["check", () => Promise.reject(new Error("offline"))],
  ["download", async () => ({ isUpdateAvailable: true, updateInfo: { version: "9.0.0" }, downloadPromise: Promise.reject(new Error("wrong checksum")) })],
])("a failed %s can be tried again and never becomes ready", async (_name, check) => {
  const { updater, updates } = setup(check);
  await updates.check();
  expect(updates.state).toEqual({ status: "failed" });
  updates.install();
  expect(updater.quitAndInstall).not.toHaveBeenCalled();
  await updates.check();
  expect(updater.checkForUpdates).toHaveBeenCalledTimes(2);
});

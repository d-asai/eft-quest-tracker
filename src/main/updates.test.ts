import { expect, test, vi } from "vitest";
import type { UpdateState } from "../shared/types";
import { Updates } from "./updates";

const newer = (version = "9.0.0") => ({ isUpdateAvailable: true, updateInfo: { version } });

function setup() {
  const seen: UpdateState[] = [];
  const updater = {
    autoDownload: true,
    autoInstallOnAppQuit: true,
    checkForUpdates: vi.fn(async () => newer()),
    downloadUpdate: vi.fn(async (): Promise<unknown> => []),
    quitAndInstall: vi.fn(),
  };
  return { seen, updater, updates: new Updates(updater, (state) => seen.push(state)) };
}

test("only tells about a newer version until the user asks for it", async () => {
  const { seen, updater, updates } = setup();
  expect([updater.autoDownload, updater.autoInstallOnAppQuit]).toEqual([false, false]);
  await updates.install();
  await updates.check();
  expect(seen).toEqual([{ status: "checking" }, { status: "available", version: "9.0.0" }]);
  expect(updater.downloadUpdate).not.toHaveBeenCalled();
  await updates.install();
  expect(updates.state).toEqual({ status: "downloading", version: "9.0.0" });
  expect(updater.downloadUpdate).toHaveBeenCalledOnce();
  expect(updater.quitAndInstall).toHaveBeenCalledOnce();
});

test("says when this is the latest version", async () => {
  const { updater, updates } = setup();
  updater.checkForUpdates.mockResolvedValue({ isUpdateAvailable: false, updateInfo: { version: "1.0.0" } });
  await updates.check();
  expect(updates.state).toEqual({ status: "latest" });
});

test("a failed check can be tried again", async () => {
  const { updater, updates } = setup();
  updater.checkForUpdates.mockRejectedValueOnce(new Error("offline"));
  await updates.check();
  expect(updates.state).toEqual({ status: "failed" });
  await updates.check();
  expect(updates.state.status).toBe("available");
});

test("a failed download is never installed, and can be tried again", async () => {
  const { updater, updates } = setup();
  updater.downloadUpdate.mockRejectedValueOnce(new Error("wrong checksum"));
  await updates.check();
  await updates.install();
  expect(updates.state).toEqual({ status: "available", version: "9.0.0", downloadFailed: true });
  expect(updater.quitAndInstall).not.toHaveBeenCalled();
  await updates.install();
  expect(updater.quitAndInstall).toHaveBeenCalledOnce();
});

test("a version on offer stays while looking again, until there is a newer one", async () => {
  const { seen, updater, updates } = setup();
  await updates.check();
  await updates.check();
  updater.checkForUpdates.mockRejectedValueOnce(new Error("offline"));
  await updates.check();
  expect(seen).toHaveLength(2);
  updater.checkForUpdates.mockResolvedValue(newer("9.1.0"));
  await updates.check();
  expect(updates.state).toEqual({ status: "available", version: "9.1.0" });
});

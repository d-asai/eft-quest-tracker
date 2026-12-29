import { expect, test } from "vitest";
import { isTicked, localTime, resolveQuest } from "./corrections";

const log = (status: "started" | "failed" | "finished", time: string) => ({ status, time: `2026-12-${time}` });
const manual = (status: "active" | "completed" | "removed", time: string) => ({ status, time: `2026-12-${time}` });

test("the log decides when there is no correction", () => {
  expect(resolveQuest(log("started", "10 10:00"), undefined)).toMatchObject({ status: "active", manual: false });
  expect(resolveQuest(log("finished", "10 10:00"), undefined)).toMatchObject({ status: "completed" });
  expect(resolveQuest(log("failed", "10 10:00"), undefined)).toMatchObject({ status: "failed" });
  expect(resolveQuest(undefined, undefined)).toBeNull();
});

test("a correction overrides an older log event", () => {
  expect(resolveQuest(log("started", "10 10:00"), manual("completed", "10 11:00"))).toMatchObject({ status: "completed", manual: true });
  expect(resolveQuest(log("started", "10 10:00"), manual("removed", "10 11:00"))).toMatchObject({ status: "removed", manual: true });
  expect(resolveQuest(undefined, manual("active", "10 11:00"))).toMatchObject({ status: "active", manual: true });
});

test("a newer log event overrides an older correction", () => {
  expect(resolveQuest(log("started", "10 12:00"), manual("removed", "10 11:00"))).toMatchObject({ status: "active", manual: false });
  expect(resolveQuest(log("finished", "10 12:00"), manual("active", "10 11:00"))).toMatchObject({ status: "completed", manual: false });
  expect(resolveQuest(log("failed", "10 12:00"), manual("active", "10 11:00"))).toMatchObject({ status: "failed", manual: false });
});

test("the wipe date hides older events and corrections", () => {
  expect(resolveQuest(log("started", "10 10:00"), manual("active", "11 10:00"), "2026-12-12")).toBeNull();
  expect(resolveQuest(log("started", "12 00:00"), manual("removed", "11 10:00"), "2026-12-12")).toMatchObject({ status: "active" });
});

test("ticks last until the quest is started again or wiped", () => {
  expect(isTicked("2026-12-10 11:00", log("started", "10 10:00"))).toBe(true);
  expect(isTicked("2026-12-10 11:00", log("started", "10 12:00"))).toBe(false);
  expect(isTicked("2026-12-10 11:00", undefined)).toBe(true);
  expect(isTicked("2026-12-10 11:00", undefined, "2026-12-11")).toBe(false);
  expect(isTicked(undefined, undefined)).toBe(false);
});

test("local time has the same shape as the log", () => {
  expect(localTime(new Date(2026, 0, 2, 3, 4, 5, 6))).toBe("2026-01-02 03:04:05.006");
});

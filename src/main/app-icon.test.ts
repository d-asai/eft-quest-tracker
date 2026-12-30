import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, onTestFinished, test, vi } from "vitest";
import { ICON_SIZES } from "../shared/types";
import { removeOldIcons, savedIcon, saveIcon } from "./app-icon";
import { asIconPictures } from "./validate";

vi.mock("electron", () => ({ app: {}, shell: {} }));

/** Only the part of a PNG that is checked, with a filler to tell pictures apart. */
function png(size: number, filler = 0): Uint8Array {
  const data = Buffer.alloc(40, filler);
  Buffer.from("89504e470d0a1a0a", "hex").copy(data);
  data.writeUInt32BE(size, 16);
  data.writeUInt32BE(size, 20);
  return data;
}

test("saves the pictures as an icon file and keeps only the newest", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "eft-icon-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  expect(savedIcon(dir)).toBeUndefined();
  const first = saveIcon(
    dir,
    ICON_SIZES.map((size) => png(size, 1)),
  );
  const second = saveIcon(
    dir,
    ICON_SIZES.map((size) => png(size, 2)),
  );
  expect(second).not.toBe(first);
  removeOldIcons(second);
  expect(readdirSync(dir)).toEqual([path.basename(second)]);
  expect(savedIcon(dir)).toBe(second);

  const ico = readFileSync(second);
  expect([ico.readUInt16LE(2), ico.readUInt16LE(4)]).toEqual([1, ICON_SIZES.length]);
  ICON_SIZES.forEach((size, index) => {
    const at = 6 + 16 * index;
    expect(ico[at]).toBe(size % 256);
    const start = ico.readUInt32LE(at + 12);
    expect(ico.subarray(start, start + ico.readUInt32LE(at + 8))).toEqual(Buffer.from(png(size, 2)));
  });
});

test("accepts only the expected pictures", () => {
  const good = ICON_SIZES.map((size) => png(size));
  expect(asIconPictures(good)).toHaveLength(ICON_SIZES.length);
  for (const bad of [null, [], good.slice(1), [...good].reverse(), [Buffer.alloc(40), ...good.slice(1)], ["x", ...good.slice(1)]])
    expect(() => asIconPictures(bad)).toThrow("Invalid icon");
});

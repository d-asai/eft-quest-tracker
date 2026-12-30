import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { app, shell } from "electron";
import { ICON_SIZES } from "../shared/types";

const ICON_FILE = /^app-icon-[0-9a-f]{12}\.ico$/;

/** The icon that was chosen last, for the moment before the page has drawn it. */
export function savedIcon(dir: string): string | undefined {
  const file = existsSync(dir) ? readdirSync(dir).find((name) => ICON_FILE.test(name)) : undefined;
  return file && path.join(dir, file);
}

/** Saves the pictures as one .ico file. The name follows the content, because Windows remembers what an icon file looked like. */
export function saveIcon(dir: string, pngs: Uint8Array[]): string {
  const ico = toIco(pngs);
  const file = path.join(dir, `app-icon-${createHash("sha256").update(ico).digest("hex").slice(0, 12)}.ico`);
  mkdirSync(dir, { recursive: true });
  if (!existsSync(file)) writeFileSync(file, ico);
  return file;
}

/** Call this after the shortcuts have moved on to the new icon. */
export function removeOldIcons(current: string): void {
  const dir = path.dirname(current);
  for (const name of readdirSync(dir)) if (ICON_FILE.test(name) && name !== path.basename(current)) rmSync(path.join(dir, name), { force: true });
}

/** An .ico file is a list of the pictures followed by the pictures themselves. */
export function toIco(pngs: Uint8Array[]): Buffer {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(1, 2); // An icon, not a cursor.
  head.writeUInt16LE(pngs.length, 4);
  let offset = head.length;
  pngs.forEach((png, index) => {
    const at = 6 + 16 * index;
    const size = ICON_SIZES[index]!;
    head.writeUInt8(size % 256, at); // 0 stands for 256.
    head.writeUInt8(size % 256, at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(png.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([head, ...pngs]);
}

/** Where Windows keeps this app's shortcuts: Start menu, desktop and taskbar. */
export function shortcutDirs(): string[] {
  const appData = app.getPath("appData");
  return [
    path.join(appData, "Microsoft/Windows/Start Menu/Programs"),
    app.getPath("desktop"),
    path.join(appData, "Microsoft/Internet Explorer/Quick Launch/User Pinned/TaskBar"),
  ].map(path.normalize);
}

/** Changes the icon of the shortcuts that start this copy of the app, and of no others. */
export function setShortcutIcons(dirs: string[], icon: string): void {
  const name = `${path.basename(process.execPath, ".exe")}.lnk`; // The installer names both after the product.
  for (const dir of dirs) {
    const shortcut = path.join(dir, name);
    if (!existsSync(shortcut)) continue;
    try {
      const details = shell.readShortcutLink(shortcut);
      if (details.target.toLowerCase() !== process.execPath.toLowerCase() || details.icon === icon) continue;
      shell.writeShortcutLink(shortcut, "update", { ...details, icon, iconIndex: 0 });
    } catch {
      // The shortcut keeps its old icon. The app works without it.
    }
  }
}

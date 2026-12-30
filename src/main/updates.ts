import type { UpdateState } from "../shared/types";

/** The part of electron-updater that is used here. */
interface Updater {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  checkForUpdates(): Promise<{ isUpdateAvailable: boolean; updateInfo: { version: string } } | null>;
  downloadUpdate(): Promise<unknown>;
  quitAndInstall(silent: boolean, runAfter: boolean): void;
}

/** Looks for a newer version. It is only downloaded and installed when the user asks for it. */
export class Updates {
  state: UpdateState = { status: "none" };

  constructor(
    private updater: Updater,
    private changed: (state: UpdateState) => void,
  ) {
    updater.autoDownload = false;
    updater.autoInstallOnAppQuit = false;
  }

  async check(): Promise<void> {
    const { status } = this.state;
    if (status === "checking" || status === "downloading") return;
    // A version that was already found stays on offer while the app looks for an even newer one.
    const offered = status === "available";
    if (!offered) this.set({ status: "checking" });
    let next: UpdateState;
    try {
      const found = await this.updater.checkForUpdates();
      next = found?.isUpdateAvailable ? { status: "available", version: found.updateInfo.version } : { status: "latest" };
    } catch {
      next = { status: "failed" };
    }
    // The user may have started the update in the meantime.
    if (offered && (this.state.status !== "available" || next.status === "failed" || next.version === this.state.version)) return;
    this.set(next);
  }

  /** Downloads the update, closes the app, installs the update and starts the app again. */
  async install(): Promise<void> {
    if (this.state.status !== "available") return;
    const { version } = this.state;
    this.set({ status: "downloading", version });
    try {
      await this.updater.downloadUpdate();
    } catch {
      return this.set({ status: "available", version, downloadFailed: true });
    }
    this.updater.quitAndInstall(true, true);
  }

  private set(state: UpdateState): void {
    this.state = state;
    this.changed(state);
  }
}

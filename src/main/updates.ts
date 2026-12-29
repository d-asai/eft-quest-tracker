import type { UpdateState } from "../shared/types";

/** The part of electron-updater that is used here. */
interface Updater {
  checkForUpdates(): Promise<{ isUpdateAvailable: boolean; updateInfo: { version: string }; downloadPromise?: Promise<unknown> | null } | null>;
  quitAndInstall(silent: boolean, runAfter: boolean): void;
}

/** Looks for a newer version and downloads it. It is installed when the app closes, never by itself while the app is in use. */
export class Updates {
  state: UpdateState = { status: "none" };

  constructor(
    private updater: Updater,
    private changed: (state: UpdateState) => void,
  ) {}

  async check(): Promise<void> {
    if (["checking", "downloading", "ready"].includes(this.state.status)) return;
    this.set({ status: "checking" });
    try {
      const found = await this.updater.checkForUpdates();
      if (!found?.isUpdateAvailable) return this.set({ status: "latest" });
      const { version } = found.updateInfo;
      this.set({ status: "downloading", version });
      await found.downloadPromise;
      this.set({ status: "ready", version });
    } catch {
      this.set({ status: "failed" });
    }
  }

  /** Closes the app, installs the update and starts the app again. */
  install(): void {
    if (this.state.status === "ready") this.updater.quitAndInstall(true, true);
  }

  private set(state: UpdateState): void {
    this.state = state;
    this.changed(state);
  }
}

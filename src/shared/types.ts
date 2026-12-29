export type Mode = "regular" | "pve" | "seasonal";
export const MODES: readonly Mode[] = ["regular", "pve", "seasonal"];

export type QuestStatus = "active" | "completed" | "failed" | "removed";
/** The statuses a person can set. */
export type ManualStatus = Exclude<QuestStatus, "failed">;

/** A position in the game world. y is the height. */
export interface Position {
  x: number;
  y: number;
  z: number;
}

/** An item, map or anything else tarkov.dev identifies by ID. */
export interface Named {
  id: string;
  name: string;
}

/** The area where an objective takes place. */
export interface Zone {
  mapId: string;
  position: Position;
  outline: Position[];
}

export interface Objective {
  id: string;
  type: string;
  description: string;
  optional: boolean;
  count: number;
  maps: Named[];
  /** Any one of these will do. */
  items: Named[];
  /** One key from every inner list is needed. */
  requiredKeys: Named[][];
  markerItem: Named | null;
  questItem: Named | null;
  foundInRaid: boolean;
  zones: Zone[];
  /** Every spot where the quest item can be. */
  locations: { mapId: string; position: Position }[];
  done: boolean;
}

export interface Quest {
  id: string;
  /** Null when tarkov.dev has no details for this ID. */
  name: string | null;
  trader: string;
  /** Pictures from tarkov.dev. Empty when it has none. */
  traderImage: string;
  image: string;
  wikiLink: string;
  /** Empty when the quest is not tied to a map. */
  maps: Named[];
  objectives: Objective[];
  status: QuestStatus;
  /** True when a manual correction, not the log, decided the status. */
  manual: boolean;
  /** Local time of the event or correction that decided the status. */
  since: string;
}

/** A checklist tick: how many the person has, and when they said so. */
export interface Packed {
  count: number;
  time: string;
}

export interface ModeState {
  active: Quest[];
  /** Quests completed or removed by hand, so they can be undone. */
  corrected: Quest[];
  /** Checklist ticks by entry ID. */
  packed: Record<string, Packed>;
  wipeDate: string;
}

export interface AppState {
  logsDir: string;
  watching: boolean;
  /** True while the app looks for the Logs folder by itself. */
  searching: boolean;
  /** The mode the game was last seen in, or null if the logs do not say. */
  gameMode: Mode | null;
  modes: Record<Mode, ModeState>;
  /** Problems the person should know about, in plain words. */
  notices: string[];
}

export interface TaskOption {
  id: string;
  name: string;
  trader: string;
  /** "USEC" or "BEAR" when only one side gets the quest. */
  faction: string;
}

/** An item as it looks in the stash. The size is in slots. */
export interface ItemPicture {
  url: string;
  width: number;
  height: number;
}

/** Where the asked-for items are used and found on one map. */
export interface MapSpots {
  mapId: string;
  /** tarkov.dev's short name, such as "ground-zero-21". */
  mapName: string;
  locks: { keyId: string; type: string; needsPower: boolean; position: Position }[];
  spawns: { itemId: string; position: Position }[];
  /** Other maps where an item lies around loose, by item ID. */
  elsewhere: Record<string, string[]>;
  wikiLinks: Record<string, string>;
  pictures: Record<string, ItemPicture>;
}

/** Everything the window can ask the main process to do. */
export interface TrackerApi {
  getState(): Promise<AppState>;
  onState(listener: (state: AppState) => void): () => void;
  chooseLogsDir(): Promise<void>;
  /** Looks for the Logs folder and uses it. False when there is none in the usual places. */
  findLogsDir(): Promise<boolean>;
  setWipeDate(mode: Mode, date: string): Promise<void>;
  /** Null undoes the correction and goes back to what the log says. */
  setQuestStatus(mode: Mode, questId: string, status: ManualStatus | null): Promise<void>;
  setObjectiveDone(mode: Mode, questId: string, objectiveId: string, done: boolean): Promise<void>;
  setPacked(mode: Mode, entries: { id: string; count: number }[], packed: boolean): Promise<void>;
  /** Null while the map data has not been loaded. */
  getMapSpots(mode: Mode, mapId: string, itemIds: string[]): Promise<MapSpots | null>;
  /** Maps where any of these items lies around loose. Null while the map data has not been loaded. */
  getItemMaps(mode: Mode, itemIds: string[]): Promise<Named[] | null>;
  /** The HTML of the quest's wiki page. Fails when it cannot be loaded. */
  getWikiPage(mode: Mode, questId: string): Promise<string>;
  listTasks(mode: Mode): Promise<TaskOption[]>;
  retryData(): Promise<void>;
}

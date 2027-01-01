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
  /** What it took to get the quest, in plain words. */
  requirements: string[];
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
  /** False until the quest data has loaded, so that no quest is called unlisted too early. */
  hasTasks: boolean;
}

export interface AppState {
  logsDir: string;
  watching: boolean;
  /** True while the app looks for the Logs folder by itself. */
  searching: boolean;
  /** The mode the game was last seen in, or null if the logs do not say. */
  gameMode: Mode | null;
  /** The map the game loaded last, and the local time when it started loading. */
  raid: { map: Named; time: string } | null;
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

/** What a quest wants an item for. */
export interface ItemUse {
  kind: "key" | "handIn" | "find" | "questItem" | "place" | "use" | "build" | "part" | "weapon" | "wear";
  item: string;
  count: number;
  /** How many other items would do as well. */
  others: number;
  foundInRaid: boolean;
  optional: boolean;
  objectiveIds: string[];
}

/** A quest that uses an item the person searched for. */
export interface ItemQuest extends TaskOption {
  traderImage: string;
  wikiLink: string;
  maps: Named[];
  /** Null when neither the log nor the person says anything about the quest. */
  status: QuestStatus | null;
  uses: ItemUse[];
}

export interface ItemSearch {
  quests: ItemQuest[];
  /** Items that match but that no quest uses. */
  unused: string[];
}

/** An item as it looks in the stash. The size is in slots. */
export interface ItemPicture {
  url: string;
  width: number;
  height: number;
}

export interface Extract {
  name: string;
  /** Empty when tarkov.dev does not say who can use it. */
  side: "pmc" | "scav" | "shared" | "";
  /** What it costs, such as "150× Euros". */
  cost: string;
  position: Position;
}

export interface Boss {
  id: string;
  name: string;
  portrait: string;
  /** Chance to be in a raid, from 0 to 1. */
  chance: number;
  /** Seconds into the raid before it can appear. */
  after: number;
  /** Empty when tarkov.dev names no place. The position is null where the area is too large to point at. */
  places: { name: string; chance: number; position: Position | null }[];
}

/** Pictures and wiki pages by item ID. */
export interface ItemInfo {
  pictures: Record<string, ItemPicture>;
  wikiLinks: Record<string, string>;
}

/** Where the asked-for items are used and found on one map. */
export interface MapSpots extends ItemInfo {
  mapId: string;
  /** tarkov.dev's short name, such as "ground-zero-21". */
  mapName: string;
  locks: { keyId: string; type: string; needsPower: boolean; position: Position }[];
  spawns: { itemId: string; position: Position }[];
  /** False when tarkov.dev lists no loose spawns at all at the moment. */
  spawnsKnown: boolean;
  /** Other maps where an item lies around loose, by item ID. */
  elsewhere: Record<string, string[]>;
  extracts: Extract[];
  bosses: Boss[];
  /** The latest sighting of the Goons on any map. The time is in milliseconds. */
  goons: { map: string; time: number } | null;
}

/** Everything the window can ask the main process to do. */
/** In pixels. Windows picks the one that fits: title bar, taskbar, Start menu, large icons. */
export const ICON_SIZES = [16, 20, 24, 32, 40, 48, 64, 256];

export interface UpdateState {
  /** None: this copy cannot update itself, because it is run from the source code. */
  status: "none" | "checking" | "latest" | "available" | "downloading" | "failed";
  /** The newer version, once one is found. */
  version?: string;
  /** Set after a download that did not work. */
  downloadFailed?: boolean;
}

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
  /** Maps where any of these items lies around loose. Null while that is not known. */
  getItemMaps(mode: Mode, itemIds: string[]): Promise<Named[] | null>;
  /** Empty while the item data has not been loaded. */
  getItemInfo(mode: Mode, itemIds: string[]): Promise<ItemInfo>;
  /** The HTML of the quest's wiki page. Fails when it cannot be loaded. */
  getWikiPage(mode: Mode, questId: string): Promise<string>;
  listTasks(mode: Mode): Promise<TaskOption[]>;
  /** Finds items by name or short name, and the quests that use them. */
  searchItems(mode: Mode, search: string): Promise<ItemSearch>;
  retryData(): Promise<void>;
  getUpdate(): Promise<UpdateState>;
  onUpdate(listener: (state: UpdateState) => void): () => void;
  checkForUpdate(): Promise<void>;
  /** Downloads the update, closes the app, installs the update and starts the app again. */
  installUpdate(): Promise<void>;
  /** One PNG for each of ICON_SIZES. */
  setAppIcon(pngs: Uint8Array[]): Promise<void>;
}

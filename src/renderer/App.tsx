import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { version } from "../../package.json";
import { orderQuests } from "../shared/quest-order";
import { MODES, type AppState, type Mode, type Named, type UpdateState } from "../shared/types";
import { AddQuest } from "./AddQuest";
import { applyIcon } from "./app-icon";
import { ChecklistView } from "./ChecklistView";
import { NoQuests } from "./EmptyState";
import { MODE_NAMES, releaseUrl } from "./format";
import { Icon, type IconName } from "./Icon";
import { QuestDetails } from "./QuestDetails";
import { QuestList, SEARCH_ID } from "./QuestList";
import { asStrings, useSaved } from "./saved";
import { SettingsView, type SettingsSection } from "./SettingsView";
import { SplitView } from "./SplitView";
import { applyTheme, loadTheme } from "./theme";

/** What the raid view shows: a map, and possibly a quest to point out on it. */
export interface Raid {
  map: Named | null;
  questId: string | null;
}

/** Opens the map only while this is recent, so that starting the app does not bring up an old raid. */
const RAID_START_MS = 10 * 60_000;

const DECLINED_KEY = "declined-update";

type View = "quests" | "checklist" | "settings";
const VIEWS: { view: View; name: string; short: string; icon: IconName }[] = [
  { view: "quests", name: "Quests", short: "Quests", icon: "quests" },
  { view: "checklist", name: "Pre-raid checklist", short: "Raid", icon: "map" },
  { view: "settings", name: "Settings", short: "Settings", icon: "settings" },
];

export function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [mode, setMode] = useState<Mode>("regular");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [view, setView] = useState<View>("quests");
  const [raid, setRaid] = useState<Raid>({ map: null, questId: null });
  const [section, setSection] = useState<SettingsSection>("logs");
  const [pinned, setPinned] = useSaved("pinned-quests", readPinned);
  const [theme, setTheme] = useState(loadTheme);
  const [update, setUpdate] = useState<UpdateState>({ status: "none" });
  /** The version the user said "Not now" to. It is not announced again. */
  const [declined, setDeclined] = useState(() => localStorage.getItem(DECLINED_KEY));

  useEffect(() => applyTheme(theme), [theme]);
  useEffect(() => {
    const timer = setTimeout(() => void applyIcon(theme), 300); // The colour picker changes the theme many times a second.
    return () => clearTimeout(timer);
  }, [theme.icon, theme.accent, theme.background]);
  useEffect(() => {
    const stop = window.tracker.onState(setState);
    void window.tracker.getState().then(setState);
    return stop;
  }, []);
  useEffect(() => {
    const stop = window.tracker.onUpdate(setUpdate);
    void window.tracker.getUpdate().then(setUpdate);
    return stop;
  }, []);

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "f" || !event.ctrlKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      flushSync(() => setView("quests"));
      const search = document.getElementById(SEARCH_ID) as HTMLInputElement | null;
      search?.focus();
      search?.select();
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);

  // Follow the game when it switches mode; the tabs still let you look at another one.
  const gameMode = state?.gameMode ?? null;
  useEffect(() => {
    if (gameMode) setMode(gameMode);
  }, [gameMode]);

  // Open the map that the game is loading, in the mode the game is in.
  const gameRaid = state?.raid ?? null;
  useEffect(() => {
    if (!gameRaid || Date.now() - Date.parse(gameRaid.time.replace(" ", "T")) > RAID_START_MS) return;
    if (gameMode) setMode(gameMode);
    setRaid({ map: gameRaid.map, questId: null });
    setView("checklist");
  }, [gameRaid?.time]);

  if (!state) return null;
  const { active, corrected } = state.modes[mode];
  const pins = pinned[mode];
  const togglePin = (id: string) => setPinned({ ...pinned, [mode]: pins.includes(id) ? pins.filter((other) => other !== id) : [...pins, id] });
  const selected = active.find((quest) => quest.id === selectedId) ?? orderQuests(active, "recent", pins)[0];
  const otherMode = gameMode === mode ? null : gameMode;
  const addQuest = () => {
    setView("quests");
    setAdding(true);
  };
  const openQuest = (id: string) => {
    setView("quests");
    setSelectedId(id);
    setAdding(false);
  };
  const noQuests = <NoQuests mode={mode} otherMode={otherMode} onSwitch={setMode} onAdd={addQuest} />;

  return (
    <div className="app">
      <header>
        <strong className="brand">
          [<span>eft quests</span>]
        </strong>
        <nav aria-label="Game mode">
          {MODES.map((name) => (
            <button key={name} className="tab" aria-pressed={name === mode} onClick={() => setMode(name)}>
              {MODE_NAMES[name]} <span className="count">{state.modes[name].active.length}</span>{" "}
              {name === gameMode && <span className="in-game" title="The mode the game was last in">in game</span>}
            </button>
          ))}
        </nav>
        {otherMode && (
          <button className="switch-mode" title={`You are viewing ${MODE_NAMES[mode]}. The game was last in ${MODE_NAMES[otherMode]}.`} onClick={() => setMode(otherMode)}>
            <span>Game was last in {MODE_NAMES[otherMode]}</span> Switch to {MODE_NAMES[otherMode]}
          </button>
        )}
      </header>

      <div className="body">
        <nav className="rail" aria-label="View">
          {VIEWS.map(({ view: name, name: label, short, icon }) => (
            <button key={name} aria-label={label} title={label} aria-pressed={name === view} onClick={() => setView(name)}>
              <Icon name={icon} />
              {short}
            </button>
          ))}
        </nav>

        <div className="content">
          {state.notices.map((notice) => (
            <p key={notice} className="notice" role="status">
              {notice}
              {notice.includes("tarkov.dev") && <button onClick={() => void window.tracker.retryData()}>Try again</button>}
            </p>
          ))}

          {update.version && update.version !== declined && (
            <div className="notice update" role="status">
              <p>
                {update.status === "downloading"
                  ? `Downloading version ${update.version}. The app restarts when it is done.`
                  : update.downloadFailed
                    ? `Version ${update.version} could not be downloaded.`
                    : `Version ${update.version} is available. You have ${version}.`}
              </p>
              {update.status === "available" && (
                <>
                  <button className="primary" onClick={() => void window.tracker.installUpdate()}>
                    {update.downloadFailed ? "Try again" : "Update and restart"}
                  </button>
                  <a href={releaseUrl(update.version)} target="_blank" rel="noreferrer">
                    What's new
                  </a>
                  <button
                    className="link"
                    onClick={() => {
                      localStorage.setItem(DECLINED_KEY, update.version!);
                      setDeclined(update.version!);
                    }}
                  >
                    Not now
                  </button>
                </>
              )}
            </div>
          )}

          {view === "settings" ? (
            <SettingsView state={state} update={update} theme={theme} onTheme={setTheme} section={section} onSection={setSection} />
          ) : !state.logsDir && active.length === 0 && !adding ? (
            <Welcome searching={state.searching} onAdd={() => setAdding(true)} />
          ) : view === "checklist" ? (
            <ChecklistView key={mode} mode={mode} state={state.modes[mode]} raid={raid} onRaid={setRaid} onQuest={openQuest} noQuests={noQuests} />
          ) : (
            <SplitView>
              <QuestList
                key={mode}
                mode={mode}
                active={active}
                hasTasks={state.modes[mode].hasTasks}
                corrected={corrected}
                selectedId={adding ? undefined : selected?.id}
                pinned={pins}
                onPin={togglePin}
                onSelect={(id) => {
                  setSelectedId(id);
                  setAdding(false);
                }}
                onAdd={() => setAdding(true)}
              />
              {adding ? (
                <AddQuest
                  key={mode}
                  mode={mode}
                  activeIds={active.map((quest) => quest.id)}
                  onAdded={(id) => {
                    setSelectedId(id);
                    setAdding(false);
                  }}
                  onClose={() => setAdding(false)}
                />
              ) : selected ? (
                <QuestDetails
                  key={`${mode}/${selected.id}`}
                  mode={mode}
                  quest={selected}
                  state={state.modes[mode]}
                  pinned={pins.includes(selected.id)}
                  onPin={() => togglePin(selected.id)}
                  onShow={(map) => {
                    setRaid({ map, questId: selected.id });
                    setView("checklist");
                  }}
                />
              ) : (
                <section className="panel details" aria-label="Quest details">
                  {noQuests}
                </section>
              )}
            </SplitView>
          )}
        </div>
      </div>

      <footer>
        <span className={state.watching ? "dot on" : "dot"}>{state.searching ? "Looking for logs" : state.watching ? "Watching logs" : "Not watching"}</span>
        <span className="muted game-mode">
          {gameMode === null
            ? "Game mode not seen in the logs yet"
            : gameMode === mode
              ? `Viewing ${MODE_NAMES[mode]}, same as the game`
              : `Viewing ${MODE_NAMES[mode]}. The game was last in ${MODE_NAMES[gameMode]}`}
          {gameRaid && `. Last map loaded: ${gameRaid.map.name}, ${gameRaid.time.slice(0, 16)}`}
        </span>
        {update.version && update.version === declined && (
          <button
            className="link"
            onClick={() => {
              setView("settings");
              setSection("updates");
            }}
          >
            {update.status === "downloading" ? `Downloading ${update.version}` : `Version ${update.version} is available`}
          </button>
        )}
        <span className="muted">version {version}</span>
      </footer>
    </div>
  );
}

/** IDs of pinned quests. */
function readPinned(saved: unknown): Record<Mode, string[]> {
  const from = (saved ?? {}) as Partial<Record<Mode, unknown>>;
  return { regular: asStrings(from.regular), pve: asStrings(from.pve), seasonal: asStrings(from.seasonal) };
}

function Welcome({ searching, onAdd }: { searching: boolean; onAdd(): void }) {
  return (
    <main className="welcome">
      <section className="panel" aria-label="Logs folder">
        <h2 className="panel-head">logs</h2>
        <div className="panel-body">
          {searching ? (
            <p>Looking for your Tarkov logs…</p>
          ) : (
            <>
              <p>The app could not find your Tarkov logs by itself. Choose the Logs folder inside the folder where the game is installed.</p>
              <p className="muted">The app only reads the log files and never changes them.</p>
              <div className="actions">
                <button className="primary" onClick={() => void window.tracker.chooseLogsDir()}>
                  Choose folder
                </button>
                <button onClick={onAdd}>Add quests by hand instead</button>
              </div>
            </>
          )}
        </div>
      </section>
    </main>
  );
}

import { useState } from "react";
import { version } from "../../package.json";
import { MODES, type AppState, type UpdateState } from "../shared/types";
import { iconUrl } from "./app-icon";
import { MODE_NAMES, releaseUrl } from "./format";
import { Preview } from "./Preview";
import { ACCENTS, BACKGROUNDS, DEFAULT_THEME, ICONS, parseColour, TEXT_SIZES, type Theme } from "./theme";

interface Props {
  state: AppState;
  update: UpdateState;
  theme: Theme;
  onTheme(theme: Theme): void;
  section: SettingsSection;
  onSection(section: SettingsSection): void;
}

export type SettingsSection = "logs" | "wipes" | "appearance" | "updates" | "about";
const SECTIONS: [SettingsSection, string][] = [
  ["logs", "Game logs"],
  ["wipes", "Wipe dates"],
  ["appearance", "Appearance"],
  ["updates", "Updates"],
  ["about", "About"],
];
const ROWS: [name: string, rows: Theme["rows"]][] = [
  ["Standard", "standard"],
  ["Compact", "compact"],
];
const SOURCE = "https://github.com/d-asai/eft-quest-tracker/";

export function SettingsView({ state, update, theme, onTheme, section, onSection }: Props) {
  const [notFound, setNotFound] = useState(false);
  const [hex, setHex] = useState(theme.accent.toUpperCase());
  const setAccent = (accent: string) => {
    setHex(accent.toUpperCase());
    onTheme({ ...theme, accent });
  };

  return (
    <main className="settings">
      <nav aria-label="Settings">
        {SECTIONS.map(([name, label]) => (
          <button key={name} className="tab" aria-pressed={name === section} onClick={() => onSection(name)}>
            {label}
            {name === "updates" && update.version && <span className="in-game">new</span>}
          </button>
        ))}
      </nav>
      <div className="settings-page">
        {section === "logs" && (
        <section className="panel" aria-label="Game logs">
          <h2 className="panel-head">game logs</h2>
          <div className="panel-body">
            <dl>
              <dt>folder</dt>
              <dd>{state.logsDir || "not set"}</dd>
              <dt>status</dt>
              <dd className={state.watching ? "accent" : ""}>{state.searching ? "looking for it" : state.watching ? "watching" : "not watching"}</dd>
              <dt>last mode</dt>
              <dd>{state.gameMode ? MODE_NAMES[state.gameMode] : "not seen yet"}</dd>
            </dl>
            {notFound && <p role="status">No Tarkov logs found in the usual places. Choose the folder yourself.</p>}
            <div className="actions">
              <button disabled={state.searching} onClick={() => void window.tracker.findLogsDir().then((found) => setNotFound(!found))}>
                Find automatically
              </button>
              <button onClick={() => void window.tracker.chooseLogsDir().then(() => setNotFound(false))}>Choose folder</button>
            </div>
          </div>
        </section>
        )}
        {section === "wipes" && (
        <section className="panel" aria-label="Wipe dates">
          <h2 className="panel-head">wipe dates</h2>
          <div className="panel-body">
            <p className="muted">Quests from before the date are ignored.</p>
            {MODES.map((mode) => (
              <label key={mode} className="row">
                {MODE_NAMES[mode]} wipe date
                <input type="date" defaultValue={state.modes[mode].wipeDate} onChange={(event) => void window.tracker.setWipeDate(mode, event.target.value)} />
              </label>
            ))}
          </div>
        </section>
        )}
        {section === "appearance" && (
          <>
        <section className="panel" aria-label="Appearance">
          <h2 className="panel-head">appearance</h2>
          <div className="panel-body">
            <p>Accent colour</p>
            <Swatches colours={ACCENTS} chosen={theme.accent} onChoose={setAccent} />
            <div className="row start">
              <label>
                Hex{" "}
                <input
                  className="hex"
                  value={hex}
                  maxLength={7}
                  spellCheck={false}
                  aria-invalid={parseColour(hex) === null}
                  onChange={(event) => {
                    setHex(event.target.value);
                    const accent = parseColour(event.target.value);
                    if (accent) onTheme({ ...theme, accent });
                  }}
                />
              </label>
              <input
                type="color"
                aria-label="Pick any colour"
                title="Pick any colour"
                value={theme.accent}
                onChange={(event) => setAccent(event.target.value)}
              />
            </div>
            <p>Background</p>
            <Swatches colours={BACKGROUNDS} chosen={theme.background} onChoose={(background) => onTheme({ ...theme, background })} />
            <p>App icon</p>
            <div className="icons">
              {ICONS.map(([name, icon]) => (
                <button key={icon} aria-label={name} title={name} aria-pressed={icon === theme.icon} onClick={() => onTheme({ ...theme, icon })}>
                  <img src={iconUrl(icon, theme)} alt="" />
                </button>
              ))}
            </div>
            <p className="muted">It takes your colours, on the taskbar and in the Start menu. Windows can need a moment to show it.</p>
            <p>Text size</p>
            <Choice label="Text size" options={TEXT_SIZES} chosen={theme.textSize} onChoose={(textSize) => onTheme({ ...theme, textSize })} />
            <p>Row spacing</p>
            <Choice label="Row spacing" options={ROWS} chosen={theme.rows} onChoose={(rows) => onTheme({ ...theme, rows })} />
            <hr />
            <label className="check">
              <input type="checkbox" checked={theme.rainbow} onChange={(event) => onTheme({ ...theme, rainbow: event.target.checked })} />
              Rainbow top line
            </label>
            <div className="actions">
              <button
                onClick={() => {
                  onTheme({ ...theme, accent: DEFAULT_THEME.accent, background: DEFAULT_THEME.background, rainbow: false });
                  setHex(DEFAULT_THEME.accent.toUpperCase());
                }}
              >
                Reset colours
              </button>
            </div>
          </div>
        </section>
            <Preview theme={theme} />
          </>
        )}
        {section === "updates" && (
        <section className="panel" aria-label="Updates">
          <h2 className="panel-head">updates</h2>
          <div className="panel-body">
            <dl>
              <dt>version</dt>
              <dd>{version}</dd>
              <dt>status</dt>
              <dd className={update.version ? "accent" : ""} role="status">
                {updateText(update)}
              </dd>
            </dl>
            <p className="muted">The app looks for a new version every hour and tells you. It only downloads and installs one when you choose to.</p>
            <div className="actions">
              {update.status === "available" && update.version ? (
                <>
                  <button className="primary" onClick={() => void window.tracker.installUpdate()}>
                    Update and restart
                  </button>
                  <Link to={releaseUrl(update.version)}>What's new</Link>
                </>
              ) : (
                <button disabled={!["latest", "failed"].includes(update.status)} onClick={() => void window.tracker.checkForUpdate()}>
                  Check now
                </button>
              )}
            </div>
          </div>
        </section>
        )}
        {section === "about" && (
        <section className="panel" aria-label="About">
          <h2 className="panel-head">about</h2>
          <div className="panel-body">
            <p>
              EFT Quest Tracker {version}. The code is on <Link to={SOURCE}>GitHub</Link>.
            </p>
            <p>This app only reads the game's log files. It is not affiliated with Battlestate Games.</p>
            <h3>Credits</h3>
            <p>
              Quest, item and map data, and pictures of traders, quests and items, from <Link to="https://tarkov.dev/">tarkov.dev</Link>. The pictures belong to
              Battlestate Games.
            </p>
            <p>
              Quest guides and their pictures from the <Link to="https://escapefromtarkov.fandom.com/wiki/">Escape from Tarkov Wiki</Link>,{" "}
              <Link to="https://www.fandom.com/licensing">CC BY-NC-SA</Link>. Non-commercial use only.
            </p>
            <p>
              Map drawings by Shebuka and the contributors of <Link to="https://github.com/the-hideout/tarkov-dev-svg-maps">tarkov-dev-svg-maps</Link>,{" "}
              <Link to="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</Link>. Non-commercial use only. Satellite maps from{" "}
              <Link to="https://tarkov.dev/">tarkov.dev</Link>.
            </p>
          </div>
        </section>
        )}
      </div>
    </main>
  );
}

function updateText({ status, version, downloadFailed }: UpdateState): string {
  switch (status) {
    case "none":
      return "only in the installed app";
    case "checking":
      return "looking for a new version";
    case "latest":
      return "up to date";
    case "available":
      return downloadFailed ? `${version} could not be downloaded` : `${version} is available`;
    case "downloading":
      return `downloading ${version}`;
    case "failed":
      return "could not check. The app tries again every hour";
  }
}

function Swatches({ colours, chosen, onChoose }: { colours: [name: string, colour: string][]; chosen: string; onChoose(colour: string): void }) {
  return (
    <div className="swatches">
      {colours.map(([name, colour]) => (
        <button key={colour} aria-label={name} title={name} aria-pressed={colour === chosen} style={{ background: colour }} onClick={() => onChoose(colour)} />
      ))}
    </div>
  );
}

/** One of a few options, side by side. */
function Choice<T extends string | number>({ label, options, chosen, onChoose }: { label: string; options: [name: string, value: T][]; chosen: T; onChoose(value: T): void }) {
  return (
    <div className="views" role="group" aria-label={label}>
      {options.map(([name, value]) => (
        <button key={name} aria-pressed={value === chosen} onClick={() => onChoose(value)}>
          {name}
        </button>
      ))}
    </div>
  );
}

function Link({ to, children }: { to: string; children: string }) {
  return (
    <a href={to} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

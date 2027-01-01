import { iconUrl } from "./app-icon";
import { Chip } from "./Chip";
import type { Theme } from "./theme";

const QUESTS: [name: string, about: string, progress: string][] = [
  ["Debut", "Prapor · Customs", "0/1"],
  ["Pharmacist", "Therapist · Customs", "1/2"],
  ["Golden Swag", "Skier · Customs", "2/3"],
];

/** A small copy of the app with example quests. It uses the same styles, so it always looks like the real thing. */
export function Preview({ theme }: { theme: Theme }) {
  return (
    <section className="panel preview" aria-label="Preview">
      <h2 className="panel-head">preview</h2>
      <div className="preview-app" inert>
        <div className="preview-head">
          <img src={iconUrl(theme.icon, theme)} alt="" />
          <span className="tab" aria-pressed="true">
            PvP <span className="count">3</span>
          </span>
          <span className="tab">
            PvE <span className="count">0</span>
          </span>
        </div>
        <ul className="quests">
          {QUESTS.map(([name, about, progress], index) => (
            <li key={name}>
              <div className="quest" aria-current={index === 1}>
                <span className="preview-chip">
                  <Chip number={index + 1} />
                </span>
                <span className="quest-name">{name}</span>
                <span className="quest-progress">{progress}</span>
                <span className="muted">{about}</span>
              </div>
            </li>
          ))}
        </ul>
        <div className="preview-body">
          <h1>Pharmacist</h1>
          <div className="quest-actions">
            <button className="primary">Show on map</button>
            <button>Mark completed</button>
          </div>
          <progress value={1} max={2} />
          <ul className="objectives">
            <li>
              <label>
                <input type="checkbox" checked readOnly />
                <span className="objective">
                  <span>Locate the paramedic's car</span>
                </span>
              </label>
            </li>
            <li>
              <label>
                <input type="checkbox" checked={false} readOnly />
                <span className="objective">
                  <span>Obtain the case with the device</span>
                </span>
              </label>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}

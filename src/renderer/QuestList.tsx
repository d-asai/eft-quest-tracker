import { useState } from "react";
import type { Mode, Quest } from "../shared/types";
import { progress, questName } from "./format";
import { GameImage } from "./GameImage";

interface Props {
  mode: Mode;
  active: Quest[];
  corrected: Quest[];
  selectedId: string | undefined;
  onSelect(id: string): void;
  onAdd(): void;
}

const ANYWHERE = "Any map";

export function QuestList({ mode, active, corrected, selectedId, onSelect, onAdd }: Props) {
  const [search, setSearch] = useState("");
  const [map, setMap] = useState("");
  const maps = [...new Set(active.flatMap((quest) => quest.maps.map((entry) => entry.name)))].sort();

  const shown = active.filter((quest) => {
    const onMap = !map || (map === ANYWHERE ? quest.maps.length === 0 : quest.maps.some((entry) => entry.name === map));
    return onMap && `${questName(quest)} ${quest.trader}`.toLowerCase().includes(search.trim().toLowerCase());
  });

  return (
    <section className="panel list" aria-label="Active quests">
      <h2 className="panel-head">
        active quests <span className="count">{active.length}</span>
      </h2>
      <div className="filters">
        <input type="search" placeholder="Search quests or traders" aria-label="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Map" value={maps.includes(map) || map === ANYWHERE ? map : ""} onChange={(e) => setMap(e.target.value)}>
          <option value="">All maps</option>
          <option value={ANYWHERE}>Not tied to a map</option>
          {maps.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <button onClick={onAdd}>Add quest</button>
      </div>

      <div className="scroll">
        <ul className="quests">
          {shown.map((quest) => (
            <li key={quest.id}>
              <button className="quest" aria-current={quest.id === selectedId} onClick={() => onSelect(quest.id)}>
                <GameImage className="face" source={quest.traderImage} />
                <span className="quest-name">{questName(quest)}</span>
                <span className="quest-progress">{progress(quest)}</span>
                <span className="muted">
                  {[quest.trader, quest.maps.map((entry) => entry.name).join(", ")].filter(Boolean).join(" · ") || "No details on tarkov.dev"}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {shown.length === 0 && <p className="muted empty">{active.length ? "No quests match your search." : "No active quests."}</p>}

        {corrected.length > 0 && (
          <details className="corrected">
            <summary>Marked by you ({corrected.length})</summary>
            <ul>
              {corrected.map((quest) => (
                <li key={quest.id}>
                  <span>
                    {questName(quest)} <span className="muted">{quest.status}</span>
                  </span>
                  <button onClick={() => void window.tracker.setQuestStatus(mode, quest.id, null)}>Undo</button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </section>
  );
}

import { useEffect, useState } from "react";
import { matches } from "../shared/search";
import type { ItemQuest, ItemSearch, ItemUse, Mode, Named, Quest } from "../shared/types";
import { describeUse, progress, questName } from "./format";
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
const MIN_ITEM_SEARCH = 2;
const MAX_USES = 3;
const MAX_OTHERS = 50;
const NOTHING: ItemSearch = { quests: [], unused: [] };

export function QuestList({ mode, active, corrected, selectedId, onSelect, onAdd }: Props) {
  const [search, setSearch] = useState("");
  const [map, setMap] = useState("");
  const maps = [...new Set(active.flatMap((quest) => quest.maps.map((entry) => entry.name)))].sort();

  const text = search.trim();
  const found = useItemSearch(mode, text);
  const uses = new Map(found.quests.map((quest) => [quest.id, quest.uses]));

  const onMap = (quest: { maps: Named[] }) => !map || (map === ANYWHERE ? quest.maps.length === 0 : quest.maps.some((entry) => entry.name === map));
  const shown = active.filter((quest) => onMap(quest) && (uses.has(quest.id) || matches(text, `${questName(quest)} ${quest.trader}`)));
  const others = found.quests.filter((quest) => onMap(quest) && !active.some(({ id }) => id === quest.id));
  // What is finished comes last.
  const finished = (quest: ItemQuest) => Number(quest.status === "completed");
  others.sort((a, b) => finished(a) - finished(b));

  return (
    <section className="panel list" aria-label="Active quests">
      <h2 className="panel-head">
        active quests <span className="count">{active.length}</span>
      </h2>
      <div className="filters">
        <input type="search" placeholder="Search quests, items or keys" aria-label="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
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
                <Uses uses={uses.get(quest.id)} isDone={(id) => quest.objectives.some((objective) => objective.id === id && objective.done)} />
              </button>
            </li>
          ))}
        </ul>
        {shown.length === 0 && <p className="muted empty">{active.length ? "No active quests match your search." : "No active quests."}</p>}
        {shown.length + found.quests.length === 0 && found.unused.length > 0 && (
          <p className="muted empty">
            No quest on tarkov.dev asks for {found.unused.slice(0, MAX_USES).join(", ")}
            {found.unused.length > MAX_USES && ` or ${found.unused.length - MAX_USES} more items with this name`}.
          </p>
        )}

        {others.length > 0 && (
          <section aria-label="Other quests that use it">
            <h3 className="group-head">
              other quests that use it <span className="count">{others.length}</span>
            </h3>
            <ul className="quests">
              {others.slice(0, MAX_OTHERS).map((quest) => (
                <li key={quest.id} className="quest other">
                  <GameImage className="face" source={quest.traderImage} />
                  <span className="quest-name">{quest.name}</span>
                  <span className="quest-progress">{quest.status ?? "not active"}</span>
                  <span className="muted">
                    {[quest.trader, quest.faction, quest.maps.map((entry) => entry.name).join(", ")].filter(Boolean).join(" · ")}
                    {quest.wikiLink && (
                      <>
                        {" · "}
                        <a href={quest.wikiLink} target="_blank" rel="noreferrer">
                          Wiki
                        </a>
                      </>
                    )}
                  </span>
                  <Uses uses={quest.uses} />
                </li>
              ))}
            </ul>
            {others.length > MAX_OTHERS && (
              <p className="muted empty">
                Showing {MAX_OTHERS} of {others.length}. Type more of the name to narrow it down.
              </p>
            )}
          </section>
        )}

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

/** What the quest wants the found items for. */
function Uses({ uses = [], isDone = () => false }: { uses?: ItemUse[]; isDone?(objectiveId: string): boolean }) {
  return (
    <>
      {uses.slice(0, MAX_USES).map((use) => (
        <span key={describeUse(use)} className="use">
          {describeUse(use)}
          {use.objectiveIds.every(isDone) && " (done)"}
        </span>
      ))}
      {uses.length > MAX_USES && <span className="use">and {uses.length - MAX_USES} more</span>}
    </>
  );
}

/** Keeps the last answer until the next one is there, so that the list does not jump while typing. */
function useItemSearch(mode: Mode, text: string): ItemSearch {
  const [found, setFound] = useState(NOTHING);
  useEffect(() => {
    if (text.length < MIN_ITEM_SEARCH) return setFound(NOTHING);
    let current = true;
    const load = () => void window.tracker.searchItems(mode, text).then((result) => current && setFound(result));
    load();
    const stop = window.tracker.onState(load); // The items may still be loading.
    return () => {
      current = false;
      stop();
    };
  }, [mode, text]);
  return found;
}

import { useEffect, useMemo, useState } from "react";
import { buildChecklist } from "../shared/checklist";
import { countDone } from "../shared/quest-order";
import type { ItemInfo, Mode, ModeState, Named, Quest } from "../shared/types";
import { Entry, PURPOSE } from "./Entry";
import { questName } from "./format";
import { GameImage } from "./GameImage";
import { Icon } from "./Icon";
import { ObjectiveList } from "./ObjectiveList";
import { WikiGuide } from "./WikiGuide";

interface Props {
  mode: Mode;
  quest: Quest;
  state: ModeState;
  pinned: boolean;
  onPin(): void;
  /** Opens the raid view on this map, with the quest pointed out. */
  onShow(map: Named): void;
}

export function QuestDetails({ mode, quest, state, pinned, onPin, onShow }: Props) {
  const open = quest.objectives.filter((objective) => !objective.done);
  const maps = uniqueMaps(open.flatMap((objective) => objective.maps));
  const { done, total } = countDone(quest);
  const allMaps = quest.maps.map(({ name }) => name).join(", ");

  return (
    <section className="panel details" aria-label="Quest details">
      <div className="panel-body">
        <div className="banner">
          {quest.image && (
            <>
              <GameImage className="backdrop" source={quest.image} fallback={null} />
              <GameImage className="scene" source={quest.image} fallback={null} />
            </>
          )}
          <GameImage className="face" source={quest.traderImage} />
          <div>
            <h1>{questName(quest)}</h1>
            <p className="muted">
              {[quest.trader, allMaps, `${quest.manual ? "added by you" : "started"} ${quest.since.slice(0, 16)}`].filter(Boolean).join(" · ")}
              {quest.wikiLink && (
                <>
                  {" · "}
                  <a href={quest.wikiLink} target="_blank" rel="noreferrer">
                    Wiki page
                  </a>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="quest-actions">
          {maps.map((map, index) => (
            <button key={map.id} className={index === 0 ? "primary show" : ""} aria-label={`Show on map: ${map.name}`} onClick={() => onShow(map)}>
              {index === 0 && <Icon name="map" />}
              {index > 0 ? map.name : maps.length > 1 ? `Show on map: ${map.name}` : "Show on map"}
            </button>
          ))}
          <button className={maps.length === 0 ? "primary" : ""} onClick={() => void window.tracker.setQuestStatus(mode, quest.id, "completed")}>
            Mark completed
          </button>
          <button className="icon-button" popoverTarget="quest-menu" aria-label="More actions" title="More actions">
            <Icon name="more" />
          </button>
          <div id="quest-menu" popover="auto" className="menu">
            <button popoverTarget="quest-menu" onClick={onPin}>
              {pinned ? "Unpin" : "Pin to top"}
            </button>
            <button popoverTarget="quest-menu" onClick={() => void window.tracker.setQuestStatus(mode, quest.id, "removed")}>
              Remove from list
            </button>
          </div>
        </div>

        {quest.name === null ? (
          <div className="no-details">
            <Icon name="unknown" />
            <div>
              <strong>{state.hasTasks ? "No details for this quest" : "Waiting for the quest data"}</strong>
              {state.hasTasks && (
                <p>
                  This is {quest.trader ? `a quest from ${quest.trader}` : "a quest"} that tarkov.dev does not list yet, often because it is new. You can see what to do in the game. It leaves this list
                  by itself when you finish it.
                </p>
              )}
              <p className="muted">
                Quest ID <code>{quest.id}</code>
              </p>
            </div>
          </div>
        ) : (
          <>
            <Needs mode={mode} quest={quest} state={state} maps={maps} onShow={onShow} />
            <h2 className="group-head">
              <span>
                Objectives
                {quest.maps.length === 1 && <span className="muted"> on {quest.maps[0]!.name}</span>}
              </span>
              {total > 0 && (
                <span className="count">
                  {done} of {total} done
                </span>
              )}
            </h2>
            {total > 0 && <progress value={done} max={total} aria-label="Objectives done" />}
            <ObjectiveList mode={mode} questId={quest.id} objectives={quest.objectives} mapName={quest.maps.length === 1 ? quest.maps[0]!.name : undefined} />
            <p className="muted hint">The game logs do not record objective progress, so tick objectives off yourself.</p>
          </>
        )}
        <WikiGuide key={quest.id} mode={mode} questId={quest.id} link={quest.wikiLink} requirements={quest.requirements} />
      </div>
    </section>
  );
}

/** What to bring, find or hand in, and the maps where that lies around. */
function Needs({ mode, quest, state, maps, onShow }: { mode: Mode; quest: Quest; state: ModeState; maps: Named[]; onShow(map: Named): void }) {
  const entries = useMemo(() => {
    const list = buildChecklist([quest], null, state.packed, state.wipeDate);
    return [
      ...list.bring.map((entry) => ({ entry, purpose: entry.kind === "key" ? "key, bring it" : "bring" })),
      ...list.findHere.map((entry) => ({ entry, purpose: "quest item, find it in the raid" })),
      ...list.handIn.map((entry) => ({ entry, purpose: PURPOSE[entry.kind] })),
    ];
  }, [quest, state]);
  const loose = entries.filter(({ entry }) => entry.kind !== "questItem").flatMap(({ entry: { items } }) => items.map(({ id }) => id));
  const { pictures, wikiLinks, itemMaps } = useItems(mode, entries.flatMap(({ entry: { items } }) => items.map(({ id }) => id)).join(), loose.join());

  const others = (itemMaps ?? []).filter(({ id }) => !maps.some((map) => map.id === id));
  const unfinished = quest.objectives.some((objective) => !objective.done);
  return (
    <>
      {entries.length > 0 && (
        <>
          <h2 className="group-head">
            Required items{" "}
            <span className="count">
              {entries.filter(({ entry }) => entry.have).length}/{entries.length}
            </span>
          </h2>
          <ul className="items" aria-label="Required items">
            {entries.map(({ entry, purpose }) => (
              <Entry
                key={entry.id}
                mode={mode}
                entry={entry}
                wikiLinks={wikiLinks}
                picture={pictures[entry.items[0]?.id ?? ""] ?? null}
                about={[purpose, entry.foundInRaid && "found in raid", entry.optional && "optional"]}
              />
            ))}
          </ul>
        </>
      )}
      {others.length > 0 && (
        <div className="where">
          <span className="muted">{maps.length ? "Its items can also be on" : "Its items can be on"}</span>
          {others.map((map) => (
            <button key={map.id} onClick={() => onShow(map)}>
              {map.name}
            </button>
          ))}
        </div>
      )}
      {unfinished && itemMaps && maps.length + others.length === 0 && (
        <p className="muted where">Not tied to a map, and its items have no known loose spawns.</p>
      )}
    </>
  );
}

const NO_INFO: ItemInfo = { pictures: {}, wikiLinks: {} };

/** Asks again when the data changes, because it may still be loading. */
function useItems(mode: Mode, allIds: string, looseIds: string): ItemInfo & { itemMaps: Named[] | null } {
  const [info, setInfo] = useState(NO_INFO);
  const [itemMaps, setItemMaps] = useState<Named[] | null>(null);
  useEffect(() => {
    let current = true;
    const list = (ids: string) => [...new Set(ids.split(",").filter(Boolean))];
    const load = () => {
      void window.tracker.getItemInfo(mode, list(allIds)).then((found) => current && setInfo(found));
      void window.tracker.getItemMaps(mode, list(looseIds)).then((found) => current && setItemMaps(found));
    };
    load();
    const stop = window.tracker.onState(load);
    return () => {
      current = false;
      stop();
    };
  }, [mode, allIds, looseIds]);
  return { ...info, itemMaps };
}

const uniqueMaps = (maps: Named[]) => [...new Map(maps.map((map) => [map.id, map])).values()];

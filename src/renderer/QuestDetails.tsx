import { useEffect, useState } from "react";
import type { Mode, Named, Quest } from "../shared/types";
import { questName } from "./format";
import { GameImage } from "./GameImage";
import { ObjectiveList } from "./ObjectiveList";
import { WikiGuide } from "./WikiGuide";

interface Props {
  mode: Mode;
  quest: Quest;
  /** Opens the raid view on this map, with the quest pointed out. */
  onShow(map: Named): void;
}

export function QuestDetails({ mode, quest, onShow }: Props) {
  const setStatus = (status: "completed" | "removed") => void window.tracker.setQuestStatus(mode, quest.id, status);

  return (
    <section className="panel details" aria-label="Quest details">
      <h2 className="panel-head">quest</h2>
      <div className="panel-body">
        <div className="banner">
          {quest.image && <GameImage className="scene" source={quest.image} />}
          {quest.traderImage && <GameImage className="face" source={quest.traderImage} />}
          <div>
            <h1>{questName(quest)}</h1>
            <p className="muted">
              {[quest.trader, quest.manual ? `added by you ${quest.since.slice(0, 16)}` : `started ${quest.since.slice(0, 16)}`].filter(Boolean).join(" · ")}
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
        {quest.name !== null && <WhereToGo mode={mode} quest={quest} onShow={onShow} />}

        {quest.name === null ? (
          <p>
            tarkov.dev has no details for this quest. It may be a daily or weekly task, or too new to be listed. Its ID is <code>{quest.id}</code>.
          </p>
        ) : (
          <ObjectiveList mode={mode} questId={quest.id} objectives={quest.objectives} />
        )}

        <div className="actions">
          <button className="primary" onClick={() => setStatus("completed")}>
            Mark completed
          </button>
          <button onClick={() => setStatus("removed")}>Remove from list</button>
        </div>
        <p className="muted hint">The game logs do not record objective progress, so tick objectives off yourself.</p>
        {quest.wikiLink && <WikiGuide key={quest.id} mode={mode} questId={quest.id} link={quest.wikiLink} />}
      </div>
    </section>
  );
}

/** Buttons to the maps with something left to do, and to the maps where its items or keys lie around. */
function WhereToGo({ mode, quest, onShow }: Props) {
  const [itemMaps, setItemMaps] = useState<Named[] | null>(null);
  const open = quest.objectives.filter((objective) => !objective.done);
  const maps = [...new Map(open.flatMap((objective) => objective.maps).map((map) => [map.id, map])).values()];
  const itemIds = [
    ...new Set(open.flatMap((o) => [...o.items, ...o.requiredKeys.flat(), ...(o.markerItem ? [o.markerItem] : [])]).map((item) => item.id)),
  ].join();

  useEffect(() => {
    let current = true;
    const load = () => void window.tracker.getItemMaps(mode, itemIds ? itemIds.split(",") : []).then((found) => current && setItemMaps(found));
    load();
    const stop = window.tracker.onState(load); // The map data may still be loading.
    return () => {
      current = false;
      stop();
    };
  }, [mode, itemIds]);

  const others = (itemMaps ?? []).filter(({ id }) => !maps.some((map) => map.id === id));
  const row = (title: string, list: Named[]) =>
    list.length > 0 && (
      <div className="where">
        <span className="muted">{title}</span>
        {list.map((map) => (
          <button key={map.id} onClick={() => onShow(map)}>
            {map.name}
          </button>
        ))}
      </div>
    );
  if (open.length === 0) return null;
  return (
    <>
      {row("Show on map", maps)}
      {row(maps.length ? "Its items can also be on" : "Its items can be on", others)}
      {itemMaps && maps.length + others.length === 0 && <p className="muted where">Not tied to a map, and its items have no known loose spawns.</p>}
    </>
  );
}

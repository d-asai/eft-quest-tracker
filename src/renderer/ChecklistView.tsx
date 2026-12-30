import { useEffect, useMemo, useRef, useState } from "react";
import type { Raid } from "./App";
import mapConfigs from "../data/maps.json";
import { buildChecklist, isAnyMap, isOnMap, type ChecklistEntry, type EntryKind } from "../shared/checklist";
import type { MapConfig } from "../shared/map-geometry";
import { bossRef, buildMarkers, extractRef, lootEntries, questRef, type MapMarker } from "../shared/markers";
import type { MapSpots, Mode, ModeState, Named, Objective, Quest } from "../shared/types";
import { Chip } from "./Chip";
import { questName } from "./format";
import { ItemSlot } from "./ItemSlot";
import { MapInfo } from "./MapInfo";
import { MapPane } from "./MapPane";
import { ObjectiveList } from "./ObjectiveList";

interface Props {
  mode: Mode;
  state: ModeState;
  raid: Raid;
  onRaid(raid: Raid): void;
}

type MapChoice = Named & { quests: number };
type Tab = "quests" | "items" | "info";

const BRING_GROUPS: [EntryKind, string][] = [
  ["key", "Keys"],
  ["marker", "Markers"],
  ["plant", "Items to plant"],
  ["use", "Items to use"],
];
/** Up to this many alternatives are all shown. Longer lists show the first and fold the rest. */
const MAX_SHOWN = 2;

export function ChecklistView({ mode, state, raid, onRaid }: Props) {
  const [tab, setTab] = useState<Tab>("quests");
  const maps = mapsWithQuests(state.active);
  // A quest can also lead to a map that only has items for it.
  if (raid.map && !maps.some(({ id }) => id === raid.map!.id)) maps.push({ ...raid.map, quests: 0 });
  const map = raid.map ?? maps[0];

  return (
    <main className="checklist">
      {map ? (
        <RaidPlan key={`${map.id}/${raid.questId}`} mode={mode} state={state} maps={maps} map={map} questId={raid.questId} onRaid={onRaid} tab={tab} onTab={setTab} />
      ) : (
        <p className="empty muted">None of your active quests has anything left to do on a map.</p>
      )}
    </main>
  );
}

interface RaidPlanProps {
  mode: Mode;
  state: ModeState;
  maps: MapChoice[];
  map: Named;
  /** The quest to point out at first. */
  questId: string | null;
  onRaid(raid: Raid): void;
  tab: Tab;
  onTab(tab: Tab): void;
}

function RaidPlan({ mode, state, maps, map, questId, onRaid, tab, onTab }: RaidPlanProps) {
  const [selected, setSelected] = useState<string | null>(questId && questRef(questId));
  /** The quest whose objectives are shown. It stays open while one of its items is selected. */
  const [openId, setOpenId] = useState(questId);
  const list = useMemo(() => buildChecklist(state.active, map.id, state.packed, state.wipeDate), [state, map.id]);

  const itemIds = [...new Set([...list.bring, ...list.findHere, ...list.handIn].flatMap((entry) => entry.items.map((item) => item.id)))].sort().join();
  const spots = useSpots(mode, map.id, itemIds);
  const markers = useMemo(() => buildMarkers(list, spots, map.id), [list, spots, map.id]);
  const config = (mapConfigs as unknown as MapConfig[]).find(({ names }) => spots && names.includes(spots.mapName));

  const packed = list.bring.filter((entry) => entry.have);
  const loot = lootEntries(list);
  const needsOf = (quest: Quest) => loot.filter((entry) => entry.quests.some(({ id }) => id === quest.id));
  const spawnsHere = (entry: ChecklistEntry) => !entry.have && spots?.spawns.some((spawn) => entry.items.some(({ id }) => id === spawn.itemId));

  // Every active quest is in exactly one of these four.
  const others = state.active.filter((quest) => !list.quests.includes(quest));
  const itemsHere = others.filter((quest) => needsOf(quest).some(spawnsHere));
  const openMaps = (quest: Quest) => uniqueMaps(quest.objectives.filter((objective) => !objective.done).flatMap((objective) => objective.maps));
  const otherMaps = others.filter((quest) => !itemsHere.includes(quest) && openMaps(quest).length > 0);
  const noMap = others.filter((quest) => !itemsHere.includes(quest) && !otherMaps.includes(quest));
  const select = (ref: string) => setSelected((current) => (current === ref ? null : ref));
  const isPlaced = (quest: Quest) => Boolean(config) && markers.some((marker) => marker.refs.includes(questRef(quest.id)));
  const placed = list.quests.filter(isPlaced);
  const anywhere = list.quests.filter((quest) => !placed.includes(quest));
  // Numbered from top to bottom. Only quests with a pin get a number.
  const numbered = [...placed, ...itemsHere.filter(isPlaced)].map((quest) => questRef(quest.id)).join();
  const numbers = useMemo(() => new Map(numbered.split(",").filter(Boolean).map((ref, index) => [ref, index + 1])), [numbered]);
  const selectQuest = (ref: string | null) => {
    const quest = state.active.find(({ id }) => questRef(id) === ref);
    setSelected(ref);
    setOpenId(quest?.id ?? null);
    if (quest) onTab("quests");
  };
  const selectedName =
    [
      ...state.active.map((quest) => [questRef(quest.id), questName(quest)]),
      ...[...list.bring, ...list.findHere, ...list.handIn].map((entry) => [entry.id, entry.label]),
      ...(spots?.extracts ?? []).map(({ name }, index) => [extractRef(index), name]),
      ...(spots?.bosses ?? []).map(({ id, name }) => [bossRef(id), name]),
    ].find(([ref]) => ref === selected)?.[1] ?? "";
  const group = (title: string, entries: ChecklistEntry[]) =>
    entries.length > 0 && (
      <>
        <h3 className="group-head">
          {title}{" "}
          <span className="count" title="Ticked so far">
            {entries.filter((entry) => entry.have).length}/{entries.length}
          </span>
        </h3>
        <ul className="stash">
          {entries.map((entry) => (
            <ItemSlot
              key={entry.id}
              entry={entry}
              picture={spots?.pictures[entry.items[0]?.id ?? ""]}
              selected={entry.id === selected}
              onSelect={() => select(entry.id)}
              onHave={(have) => setHave(mode, entry, have)}
            />
          ))}
        </ul>
        {entries
          .filter((entry) => entry.id === selected)
          .map((entry) => (
            <ul key={entry.id} className="picked">
              <Entry mode={mode} map={map} entry={entry} spots={spots} markers={markers} />
            </ul>
          ))}
      </>
    );

  const block = (quest: Quest, objectives: Objective[]) => {
    return (
      <QuestBlock
        key={quest.id}
        mode={mode}
        map={map}
        quest={quest}
        objectives={objectives}
        needs={needsOf(quest)}
        spots={spots}
        markers={markers}
        number={numbers.get(questRef(quest.id))}
        open={quest.id === openId}
        selected={selected}
        onOpen={() => selectQuest(quest.id === openId ? null : questRef(quest.id))}
        onSelect={select}
      />
    );
  };
  const blocks = (title: string, quests: Quest[], objectives: (quest: Quest) => Objective[]) =>
    quests.length > 0 && (
      <>
        <GroupHead title={title} count={quests.length} />
        {quests.map((quest) => block(quest, objectives(quest)))}
      </>
    );
  const here = (quest: Quest) => quest.objectives.filter((objective) => isOnMap(objective, map.id));

  return (
    <div className="raid-plan">
      <section className="panel" aria-label="Checklist">
        <select
          className="map-picker"
          aria-label="Map"
          value={map.id}
          onChange={(event) => onRaid({ map: maps.find(({ id }) => id === event.target.value)!, questId: null })}
        >
          {maps.map(({ id, name, quests }) => (
            <option key={id} value={id}>
              {name} ({quests})
            </option>
          ))}
        </select>
        <div className="panel-head plan-tabs">
          <button className="tab" aria-pressed={tab === "quests"} onClick={() => onTab("quests")}>
            Quests <span className="count">{list.quests.length}</span>
          </button>
          <button className="tab" aria-pressed={tab === "items"} onClick={() => onTab("items")}>
            Items
          </button>
          <button className="tab" aria-pressed={tab === "info"} onClick={() => onTab("info")}>
            Map info
          </button>
        </div>

        <div className="panel-body">
          {tab === "info" ? (
            <MapInfo map={map} spots={spots} drawn={Boolean(config)} selected={selected} onSelect={select} />
          ) : tab === "items" ? (
            <>
              <div className="section-head">
                <h2>Bring to {map.name}</h2>
                {packed.length > 0 && (
                  <button
                    onClick={() =>
                      void window.tracker.setPacked(
                        mode,
                        packed.map(({ id, count }) => ({ id, count })),
                        false,
                      )
                    }
                  >
                    Untick all
                  </button>
                )}
              </div>
              <p className="muted">Click an item to see what it is for and where it is.</p>
              {list.bring.length === 0 && <p>Your quests here need no keys, markers or other items.</p>}
              {BRING_GROUPS.map(([kind, title]) => (
                <div key={kind}>
                  {group(
                    title,
                    list.bring.filter((entry) => entry.kind === kind),
                  )}
                </div>
              ))}
              <div className="section-head">
                <h2>Find or hand in</h2>
              </div>
              <p className="muted">You do not need to bring these.</p>
              {group(`Quest items on ${map.name}`, list.findHere)}
              {group("To hand in, from any map", list.handIn)}
              {list.findHere.length + list.handIn.length === 0 && <p>Nothing to find or hand in.</p>}
            </>
          ) : (
            <>
              {list.quests.length + itemsHere.length === 0 && <p className="muted">None of your active quests has anything to do on {map.name}.</p>}
              {blocks("On the map", placed, here)}
              {blocks(config ? `Anywhere on ${map.name}` : `To do on ${map.name}`, anywhere, here)}
              {blocks(`Items to look for on ${map.name}`, itemsHere, (quest) => quest.objectives.filter(isAnyMap))}
              {otherMaps.length > 0 && (
                <details className="more">
                  <summary>On other maps ({otherMaps.length})</summary>
                  {otherMaps.map((quest) => (
                    <div key={quest.id} className="elsewhere">
                      <strong className="entry-name">{questName(quest)}</strong>
                      <div className="where">
                        {openMaps(quest).map((other) => (
                          <button key={other.id} onClick={() => onRaid({ map: other, questId: quest.id })}>
                            {other.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </details>
              )}
              {noMap.length > 0 && (
                <details className="more">
                  <summary>Not tied to a map ({noMap.length})</summary>
                  {noMap.map((quest) => block(quest, quest.objectives.filter(isAnyMap)))}
                </details>
              )}
            </>
          )}
        </div>
      </section>

      {config ? (
        <MapPane
          config={config}
          markers={markers}
          numbers={numbers}
          selected={markers.some((marker) => marker.refs.includes(selected ?? "")) ? selected : null}
          selectedName={selectedName}
          onSelect={selectQuest}
        />
      ) : (
        <div className="panel map-pane no-map">
          {spots ? (
            <p>There is no map of {map.name} on tarkov.dev yet, so the app can only show the checklist and the map info.</p>
          ) : (
            <p className="muted">Loading map data…</p>
          )}
        </div>
      )}
    </div>
  );
}

/** Doors and spawns come from the main process. Asks again when the needed items change. */
function useSpots(mode: Mode, mapId: string, itemIds: string): MapSpots | null {
  const [spots, setSpots] = useState<MapSpots | null>(null);
  useEffect(() => {
    let current = true;
    const load = async () => {
      const found = await window.tracker.getMapSpots(mode, mapId, itemIds ? itemIds.split(",") : []);
      // An unchanged answer is ignored, so that the map is not drawn again.
      if (current && found) setSpots((shown) => (JSON.stringify(shown) === JSON.stringify(found) ? shown : found));
    };
    void load();
    const stop = window.tracker.onState(() => void load()); // The map data may still be loading, or have changed.
    return () => {
      current = false;
      stop();
    };
  }, [mode, mapId, itemIds]);
  return spots;
}

function GroupHead({ title, count }: { title: string; count: number }) {
  return (
    <h3 className="group-head">
      {title} <span className="count">{count}</span>
    </h3>
  );
}

interface QuestBlockProps {
  mode: Mode;
  map: Named;
  quest: Quest;
  objectives: Objective[];
  /** Keys and items it asks for. */
  needs: ChecklistEntry[];
  spots: MapSpots | null;
  markers: MapMarker[];
  /** Its number on the map, if it has a place there. */
  number: number | undefined;
  open: boolean;
  selected: string | null;
  onOpen(): void;
  onSelect(ref: string): void;
}

function QuestBlock({ mode, map, quest, objectives, needs, spots, markers, number, open, selected, onOpen, onSelect }: QuestBlockProps) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) box.current!.scrollIntoView({ block: "nearest" });
  }, [open]);
  const left = objectives.filter((objective) => !objective.done).length;
  const missing = needs.filter((entry) => !entry.have).length;
  const summary = [quest.trader, left > 0 && `${left} to do`, missing > 0 && `${missing} ${missing === 1 ? "item" : "items"}`];

  return (
    <div ref={box} className={open ? "quest-block selected" : "quest-block"}>
      <button className="quest-head" aria-expanded={open} onClick={onOpen}>
        {number === undefined ? <span className="chip none" /> : <Chip number={number} />}
        <strong className="entry-name">{questName(quest)}</strong>
        <span className="muted">{summary.filter(Boolean).join(" · ")}</span>
      </button>
      {open && (
        <div className="quest-body">
          {quest.name === null ? (
            <p className="muted">tarkov.dev has no details for this quest.</p>
          ) : (
            number === undefined && <p className="muted">No known place on {map.name}</p>
          )}
          <ObjectiveList mode={mode} questId={quest.id} objectives={objectives} mapName={map.name} />
          {needs.length > 0 && (
            <ul className="needs" aria-label="Needs">
              {needs.map((entry) => (
                <Entry
                  key={entry.id}
                  mode={mode}
                  map={map}
                  entry={entry}
                  spots={spots}
                  markers={markers}
                  selected={selected === entry.id}
                  onSelect={() => onSelect(entry.id)}
                  inQuest
                />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

interface EntryProps {
  mode: Mode;
  map: Named;
  entry: ChecklistEntry;
  spots: MapSpots | null;
  markers: MapMarker[];
  selected?: boolean;
  /** Set where clicking the name shows the entry on the map. */
  onSelect?(): void;
  /** Set where the entry is listed under its quest: says what it is for instead of naming the quest. */
  inQuest?: boolean;
}

const PURPOSE: Record<EntryKind, string> = { key: "key", marker: "bring", plant: "bring", use: "bring", questItem: "quest item", handIn: "hand in" };

function Entry({ mode, map, entry, spots, markers, selected = false, onSelect, inQuest }: EntryProps) {
  const onMap = markers.some((marker) => marker.refs.includes(entry.id));
  const [first, ...others] = entry.items;
  const folded = entry.items.length > MAX_SHOWN;
  const wiki = (item: Named) =>
    spots?.wikiLinks[item.id] && (
      <a className="wiki" href={spots.wikiLinks[item.id]} target="_blank" rel="noreferrer" aria-label={`Wiki page for ${item.name}`}>
        Wiki
      </a>
    );
  const name = (
    <>
      <span>
        {entry.count > 1 && <span className="amount">{entry.count.toLocaleString("en")}× </span>}
        {first?.name}
      </span>
      {!folded &&
        others.map((item) => (
          <span key={item.id}>
            <span className="or">or</span> {item.name}
          </span>
        ))}
    </>
  );
  const about = [
    inQuest ? PURPOSE[entry.kind] : entry.quests.map((quest) => quest.name).join(", "),
    entry.foundInRaid && "found in raid",
    entry.optional && "optional",
    spots && entry.kind !== "questItem" && spawnNote(map, entry, spots),
    entry.kind === "questItem" && !inQuest && !entry.have && !onMap && `not on the ${map.name} map`,
  ];

  return (
    <li className={`entry${entry.have ? " have" : ""}${selected ? " selected" : ""}`}>
      <input type="checkbox" aria-label={`I have ${entry.label}`} checked={entry.have} onChange={(event) => setHave(mode, entry, event.target.checked)} />
      {onMap && onSelect ? (
        <button className="link entry-name" aria-pressed={selected} onClick={onSelect}>
          {name}
        </button>
      ) : (
        <span className="entry-name">{name}</span>
      )}
      <div>{!folded && entry.items.map((item) => <div key={item.id}>{wiki(item)}</div>)}</div>
      {!(entry.have && inQuest) && (
        <>
          {folded && (
            <details>
              <summary>or any of {others.length} others</summary>
              <ul>
                {entry.items.map((item) => (
                  <li key={item.id}>
                    {item.name} {wiki(item)}
                  </li>
                ))}
              </ul>
            </details>
          )}
          <p className="about">{about.filter(Boolean).join(" · ")}</p>
        </>
      )}
    </li>
  );
}

const setHave = (mode: Mode, entry: ChecklistEntry, have: boolean) => void window.tracker.setPacked(mode, [{ id: entry.id, count: entry.count }], have);

/** Loose spawns leave out containers and Scav pockets, so the wiki is the next place to look. */
function spawnNote(map: Named, entry: ChecklistEntry, spots: MapSpots): string {
  if (!spots.spawnsKnown) return "loose spawns are missing from tarkov.dev right now";
  const ids = entry.items.map((item) => item.id);
  if (spots.spawns.some((spawn) => ids.includes(spawn.itemId))) return "";
  const elsewhere = [...new Set(ids.flatMap((id) => spots.elsewhere[id] ?? []))];
  return elsewhere.length ? `no loose spawn on ${map.name}, only on ${elsewhere.join(", ")}` : "no loose spawn on any map";
}

const uniqueMaps = (maps: Named[]) => [...new Map(maps.map((map) => [map.id, map])).values()];

/** Maps where an active quest still has something to do, busiest first. */
function mapsWithQuests(active: Quest[]): MapChoice[] {
  const maps = new Map<string, MapChoice>();
  for (const quest of active) {
    const open = quest.objectives.filter((objective) => !objective.done).flatMap((objective) => objective.maps);
    for (const map of new Map(open.map((entry) => [entry.id, entry])).values()) {
      maps.set(map.id, { ...map, quests: (maps.get(map.id)?.quests ?? 0) + 1 });
    }
  }
  return [...maps.values()].sort((a, b) => b.quests - a.quests || a.name.localeCompare(b.name));
}

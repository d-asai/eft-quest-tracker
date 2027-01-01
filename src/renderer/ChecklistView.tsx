import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Raid } from "./App";
import mapConfigs from "../data/maps.json";
import { buildChecklist, isAnyMap, isOnMap, type ChecklistEntry, type EntryKind } from "../shared/checklist";
import type { MapConfig } from "../shared/map-geometry";
import { bossRef, buildMarkers, extractRef, lootEntries, objectiveRef, questRef, type MapMarker } from "../shared/markers";
import type { ItemPicture, MapSpots, Mode, ModeState, Named, Objective, Quest } from "../shared/types";
import { Chip, questColour } from "./Chip";
import { EmptyState } from "./EmptyState";
import { Entry, PURPOSE, setHave } from "./Entry";
import { questName } from "./format";
import { GameImage } from "./GameImage";
import { Icon } from "./Icon";
import { ItemSlot } from "./ItemSlot";
import { MapInfo } from "./MapInfo";
import { MapPane } from "./MapPane";
import { ObjectiveList, withoutMap } from "./ObjectiveList";
import { useSaved } from "./saved";

interface Props {
  mode: Mode;
  state: ModeState;
  raid: Raid;
  onRaid(raid: Raid): void;
  /** Opens the page of a quest. */
  onQuest(questId: string): void;
  /** Shown instead of the map when this mode has no active quests. */
  noQuests: ReactNode;
}

type MapChoice = Named & { quests: number };
type Tab = "quests" | "items" | "info";

const BRING_GROUPS: [EntryKind, string][] = [
  ["key", "Keys"],
  ["marker", "Markers"],
  ["plant", "Items to plant"],
  ["use", "Items to use"],
];
/** Nothing is under the mouse. Always the same list, so that setting it again changes nothing. */
const NO_REFS: readonly string[] = [];

export function ChecklistView({ mode, state, raid, onRaid, onQuest, noQuests }: Props) {
  const [tab, setTab] = useState<Tab>("quests");
  const maps = mapsWithQuests(state.active);
  // A quest can also lead to a map that only has items for it.
  if (raid.map && !maps.some(({ id }) => id === raid.map!.id)) maps.push({ ...raid.map, quests: 0 });
  const map = raid.map ?? maps[0];

  return (
    <main className="checklist">
      {map ? (
        <RaidPlan key={`${map.id}/${raid.questId}`} mode={mode} state={state} maps={maps} map={map} questId={raid.questId} onRaid={onRaid} onQuest={onQuest} tab={tab} onTab={setTab} noQuests={noQuests} />
      ) : state.active.length === 0 ? (
        noQuests
      ) : (
        <EmptyState icon="map" title="Nothing left to do on a map">
          <p className="muted">None of your active quests needs a raid. The map opens by itself when the game loads one.</p>
        </EmptyState>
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
  onQuest(questId: string): void;
  tab: Tab;
  onTab(tab: Tab): void;
  noQuests: ReactNode;
}

function RaidPlan({ mode, state, maps, map, questId, onRaid, onQuest, tab, onTab, noQuests }: RaidPlanProps) {
  const [selected, setSelected] = useState<string | null>(questId && questRef(questId));
  /** The quest whose objectives are shown. It stays open while one of its items is selected. */
  const [openId, setOpenId] = useState(questId);
  /** What is under the mouse, in the list or on the map. Everything that belongs to it lights up. */
  const [hovered, setHovered] = useState(NO_REFS);
  const [sidebar, setSidebar] = useSaved("raid-sidebar", (saved) => saved !== false);
  const list = useMemo(() => buildChecklist(state.active, map.id, state.packed, state.wipeDate), [state, map.id]);

  const itemIds = [...new Set([...list.bring, ...list.findHere, ...list.handIn].flatMap((entry) => entry.items.map((item) => item.id)))].sort().join();
  const spots = useSpots(mode, map.id, itemIds);
  const markers = useMemo(() => buildMarkers(list, spots, map.id), [list, spots, map.id]);
  const config = (mapConfigs as unknown as MapConfig[]).find(({ names }) => spots && names.includes(spots.mapName));

  const packed = list.bring.filter((entry) => entry.have);
  const loot = lootEntries(list);
  const needsOf = (quest: Quest) => loot.filter((entry) => entry.quests.some(({ id }) => id === quest.id));

  // Every active quest is in exactly one of these four.
  const others = state.active.filter((quest) => !list.quests.includes(quest));
  const itemsHere = others.filter((quest) => needsOf(quest).some((entry) => !entry.have && hasSpawn(spots, entry)));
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
              <MapEntry mode={mode} map={map} entry={entry} spots={spots} markers={markers} />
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
        hovered={hovered}
        onHover={(ref) => setHovered(ref === null ? NO_REFS : [ref])}
        onOpen={() => selectQuest(quest.id === openId ? null : questRef(quest.id))}
        onSelect={select}
        onQuest={() => onQuest(quest.id)}
      />
    );
  };
  const blocks = (title: string, quests: Quest[], objectives: (quest: Quest) => Objective[]) =>
    quests.length > 0 && (
      <Group title={title} count={quests.length} reveal={quests.some(({ id }) => id === openId)}>
        {quests.map((quest) => block(quest, objectives(quest)))}
      </Group>
    );
  const here = (quest: Quest) => quest.objectives.filter((objective) => isOnMap(objective, map.id));

  return (
    <div className={sidebar || !config ? "raid-plan" : "raid-plan map-only"}>
      <section className="panel plan" aria-label="Checklist">
        <div className="map-choice">
          <Icon name="map" />
          <strong>{map.name}</strong>
          <span className="muted">{countOf(maps.find(({ id }) => id === map.id)?.quests ?? 0, "quest")}</span>
          <Icon name="down" />
          {/* Covers the whole row, and is only seen once it opens. */}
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
        </div>
        <div className="plan-tabs">
          <button className="tab" aria-pressed={tab === "quests"} onClick={() => onTab("quests")}>
            Quests <span className="count">{list.quests.length}</span>
          </button>
          <button className="tab" aria-pressed={tab === "items"} onClick={() => onTab("items")}>
            Items{" "}
            {list.bring.length > 0 && (
              <span className="count" title="Packed so far">
                {packed.length}/{list.bring.length}
              </span>
            )}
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
          ) : state.active.length === 0 ? (
            noQuests
          ) : (
            <>
              {list.bring.length > 0 && <BringBar entries={list.bring.filter((entry) => !entry.have)} spots={spots} onOpen={() => onTab("items")} />}
              {list.quests.length + itemsHere.length === 0 && <p className="muted">None of your active quests has anything to do on {map.name}.</p>}
              {blocks("On the map", placed, here)}
              {blocks(config ? `Anywhere on ${map.name}` : `To do on ${map.name}`, anywhere, here)}
              {blocks(`Items to look for on ${map.name}`, itemsHere, (quest) => quest.objectives.filter(isAnyMap))}
              {otherMaps.length > 0 && (
                <Group title="On other maps" count={otherMaps.length} folded>
                  {otherMaps.map((quest) => (
                    <div key={quest.id} className="elsewhere">
                      <GameImage className="face" source={quest.traderImage} />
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
                </Group>
              )}
              {noMap.length > 0 && (
                <Group title="Not tied to a map" count={noMap.length} folded reveal={noMap.some(({ id }) => id === openId)}>
                  {noMap.map((quest) => block(quest, quest.objectives.filter(isAnyMap)))}
                </Group>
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
          hovered={hovered}
          onHover={setHovered}
          sidebar={sidebar}
          onSidebar={setSidebar}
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

interface GroupProps {
  title: string;
  count: number;
  /** Starts folded away. */
  folded?: boolean;
  /** Unfolds it, because something in it was chosen on the map. */
  reveal?: boolean;
  children: ReactNode;
}

function Group({ title, count, folded = false, reveal = false, children }: GroupProps) {
  const box = useRef<HTMLDetailsElement>(null);
  // Before the chosen quest scrolls itself into view.
  useLayoutEffect(() => {
    if (reveal) box.current!.open = true;
  }, [reveal]);
  return (
    <details ref={box} className={folded ? "group more" : "group"} open={!folded}>
      <summary>
        <Icon name="down" /> {title} <span className="count">{count}</span>
      </summary>
      {children}
    </details>
  );
}

/** Whether it lies around somewhere on this map. */
const hasSpawn = (spots: MapSpots | null, entry: ChecklistEntry) => spots?.spawns.some((spawn) => entry.items.some(({ id }) => id === spawn.itemId)) ?? false;

const MAX_PICTURES = 5;
/** On a quest card, beside its name. */
const MAX_ON_CARD = 3;

/** What is still missing for this map, at a glance. Leads to the items. */
function BringBar({ entries, spots, onOpen }: { entries: ChecklistEntry[]; spots: MapSpots | null; onOpen(): void }) {
  return (
    <button className={entries.length > 0 ? "bring" : "bring done"} onClick={onOpen}>
      <Icon name={entries.length > 0 ? "bag" : "check"} />
      <strong>{entries.length > 0 ? `Bring ${countOf(entries.length, "item")}` : "Everything is packed"}</strong>
      <ItemPictures entries={entries} spots={spots} />
      <Icon name="next" />
    </button>
  );
}

function ItemPictures({ entries, spots, max = MAX_PICTURES }: { entries: ChecklistEntry[]; spots: MapSpots | null; max?: number }) {
  if (entries.length === 0) return null;
  return (
    <span className="item-pictures">
      {entries.slice(0, max).map((entry) => (
        <span key={entry.id} title={entry.label}>
          <GameImage className="item-picture" source={spots?.pictures[entry.items[0]?.id ?? ""]?.url ?? ""} />
        </span>
      ))}
      {entries.length > max && <span className="muted">+{entries.length - max}</span>}
    </span>
  );
}

const countOf = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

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
  hovered: readonly string[];
  /** Gets questRef(), objectiveRef() or a checklist entry ID, and null when the mouse leaves. */
  onHover(ref: string | null): void;
  onOpen(): void;
  onSelect(ref: string): void;
  onQuest(): void;
}

function QuestBlock({ mode, map, quest, objectives, needs, spots, markers, number, open, selected, hovered, onHover, onOpen, onSelect, onQuest }: QuestBlockProps) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) box.current!.scrollIntoView({ block: "nearest" });
  }, [open]);
  const left = objectives.filter((objective) => !objective.done);
  // Required ones first, because those finish the quest.
  const next = left.find((objective) => !objective.optional) ?? left[0];
  const missing = needs.filter((entry) => !entry.have);
  const nextStep = () => {
    if (next) return withoutMap(next.description, map.name) || "Objective without a description";
    const here = missing.find((entry) => hasSpawn(spots, entry));
    const item = here ?? missing[0];
    if (item) return `${item.kind === "handIn" && !here ? "Hand in" : "Find"} ${item.label}`;
    return quest.name === null ? "Not listed on tarkov.dev yet" : "Nothing left to do";
  };

  const ref = questRef(quest.id);
  const looks = ["quest-block", number !== undefined && questColour(number), open && "selected", hovered.includes(ref) && "lit"];

  return (
    <div ref={box} className={looks.filter(Boolean).join(" ")} onMouseEnter={() => onHover(ref)} onMouseLeave={() => onHover(null)}>
      <button className="quest-head" aria-expanded={open} onClick={onOpen}>
        <span className="quest-mark">
          <GameImage className="face" source={quest.traderImage} />
          {number !== undefined && <Chip number={number} />}
        </span>
        <strong className="entry-name">{questName(quest)}</strong>
        <span className="card-side">
          {!open && <ItemPictures entries={missing} spots={spots} max={MAX_ON_CARD} />}
          <Icon name="down" />
        </span>
        {open ? (
          <span className="muted">{[quest.trader, left.length > 0 && `${left.length} to do`].filter(Boolean).join(" · ")}</span>
        ) : (
          <span className="next">
            {nextStep()} {left.length > 1 && <span className="muted">+{left.length - 1} more</span>}
          </span>
        )}
      </button>
      {open && (
        <div className="quest-body">
          {quest.name === null ? (
            <p className="muted">tarkov.dev has no details for this quest.</p>
          ) : (
            number === undefined && <p className="muted">No known place on {map.name}</p>
          )}
          <ObjectiveList
            mode={mode}
            questId={quest.id}
            objectives={objectives}
            mapName={map.name}
            isLit={(id) => hovered.includes(objectiveRef(id))}
            onHover={(id) => onHover(id === null ? ref : objectiveRef(id))}
          />
          {needs.length > 0 && (
            <ul className="needs" aria-label="Needs">
              {needs.map((entry) => (
                <MapEntry
                  key={entry.id}
                  mode={mode}
                  map={map}
                  entry={entry}
                  spots={spots}
                  markers={markers}
                  picture={spots?.pictures[entry.items[0]?.id ?? ""] ?? null}
                  selected={selected === entry.id}
                  lit={hovered.includes(entry.id)}
                  onSelect={() => onSelect(entry.id)}
                  onHover={(over) => onHover(over ? entry.id : ref)}
                  inQuest
                />
              ))}
            </ul>
          )}
          <button className="link" onClick={onQuest}>
            Guide and details
          </button>
        </div>
      )}
    </div>
  );
}

interface MapEntryProps {
  mode: Mode;
  map: Named;
  entry: ChecklistEntry;
  spots: MapSpots | null;
  markers: MapMarker[];
  /** Set where the row has a picture. Null when there is none to show. */
  picture?: ItemPicture | null;
  selected?: boolean;
  lit?: boolean;
  /** Set where clicking the name shows the entry on the map. */
  onSelect?(): void;
  /** Set where the entry is listed under its quest: says what it is for instead of naming the quest. */
  inQuest?: boolean;
  onHover?(over: boolean): void;
}

/** An entry with what there is to say about it on this map. */
function MapEntry({ mode, map, entry, spots, markers, onSelect, inQuest, ...rest }: MapEntryProps) {
  const onMap = markers.some((marker) => marker.refs.includes(entry.id));
  const about = [
    inQuest ? PURPOSE[entry.kind] : entry.quests.map((quest) => quest.name).join(", "),
    entry.foundInRaid && "found in raid",
    entry.optional && "optional",
    spots && entry.kind !== "questItem" && spawnNote(map, entry, spots),
    entry.kind === "questItem" && !inQuest && !entry.have && !onMap && `not on the ${map.name} map`,
  ];
  return <Entry mode={mode} entry={entry} wikiLinks={spots?.wikiLinks ?? {}} about={about} onSelect={onMap ? onSelect : undefined} brief={inQuest ?? false} {...rest} />;
}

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

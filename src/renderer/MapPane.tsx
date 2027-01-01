import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { groupNearby, textBox, withoutOverlaps, type Box } from "../shared/map-layout";
import { boundsToLatLng, floorsAt, fromPixel, toLatLng, toPixel, turnedAngle, turnedTile, type MapConfig } from "../shared/map-geometry";
import { questRef, type MapMarker, type MarkerKind } from "../shared/markers";
import { Chip, chipHtml, FIXED, KINDS, questColour } from "./Chip";
import { Icon, type IconName } from "./Icon";
import { floorImage, loadDrawing } from "./map-drawing";

interface Props {
  config: MapConfig;
  markers: MapMarker[];
  /** The number in the quest list, by questRef(). */
  numbers: ReadonlyMap<string, number>;
  /** Markers with this ref are pointed out. */
  selected: string | null;
  /** What the selected entry is called. */
  selectedName: string;
  onSelect(ref: string | null): void;
  /** Markers with one of these refs light up. */
  hovered: readonly string[];
  onHover(refs: readonly string[]): void;
  /** Whether the list beside the map is shown. */
  sidebar: boolean;
  onSidebar(shown: boolean): void;
}

const NO_REFS: readonly string[] = [];
const PIN_HEIGHT = 22;
/** As wide as the chips in styles.css. */
const CHIP_WIDTH = 22;
const WIDE_CHIP_WIDTH = 36;
const MAX_CHIPS = 3;
const DOT_SIZE = 10;
/** Item and key spawns are only shown for the quest you pick, unless you switch them on. */
const HIDDEN_AT_FIRST = ["scavExtract", "keySpawn", "itemSpawn"];
const LAYERS_KEY = "map-layers";
function savedLayers(): ReadonlySet<string> {
  try {
    const hidden: unknown = JSON.parse(localStorage.getItem(LAYERS_KEY) ?? "null");
    if (Array.isArray(hidden)) return new Set(hidden.map(String));
  } catch {
    // Falls back to the default below.
  }
  return new Set(HIDDEN_AT_FIRST);
}
const turnKey = (config: MapConfig) => `map-turn/${config.names[0]}`;
const savedTurn = (config: MapConfig) => [0, 1, 2, 3].find((quarters) => String(quarters) === localStorage.getItem(turnKey(config))) ?? 0;
/** Which maps are shown differently from their default, kept on this PC. */
type View = "drawing" | "satellite";
const viewKey = (config: MapConfig) => `map-view/${config.names[0]}`;
function savedView(config: MapConfig): View {
  if (!config.tiles) return "drawing";
  if (!config.drawing) return "satellite";
  const saved = localStorage.getItem(viewKey(config));
  return saved === "drawing" || saved === "satellite" ? saved : config.preferTiles ? "satellite" : "drawing";
}
/** Below this size, in percent, a label names a single shop or room. */
const SMALL_LABEL = 75;
/** How far to zoom in, from the whole map, before small names and the names of pins appear. */
const CLOSE_UP = 1;
const DRAWING_CREDIT =
  'Map: <a href="https://github.com/the-hideout/tarkov-dev-svg-maps" target="_blank">{author}, tarkov-dev-svg-maps</a>, ' +
  '<a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank">CC BY-NC-SA 4.0</a> | Data: <a href="https://tarkov.dev/" target="_blank">tarkov.dev</a>';
const SATELLITE_CREDIT = 'Map and data: <a href="https://tarkov.dev/" target="_blank">tarkov.dev</a>';

export function MapPane({ config, markers, numbers, selected, selectedName, onSelect, hovered, onHover, sidebar, onSidebar }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const [svg, setSvg] = useState("");
  const mainFloor = config.mainFloor ?? "Main level";
  const [floor, setFloor] = useState(mainFloor);
  const [view, setView] = useState(() => savedView(config));
  const [unreachable, setUnreachable] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [zoom, setZoom] = useState(0);
  const wholeMap = useRef(0);
  const [hidden, setHidden] = useState(savedLayers);
  /** Quarter turns to the right. */
  const [chosenTurn, setChosenTurn] = useState(() => savedTurn(config));
  /** The map with the turn it was made for. Turning makes a new one. */
  const [{ map, quarters }, setShown] = useState<{ map: L.Map | null; quarters: number }>({ map: null, quarters: 0 });
  /** The pins that are on the map now. */
  const pinsShown = useRef<Pin[]>([]);
  /** Where the map was before it was turned, unless all of it was in view. */
  const lastView = useRef<{ center: L.LatLng; zoom: number } | null>(null);

  const placed = useMemo(() => {
    return markers.map((marker) => {
      const floors = floorsAt(marker.position, config.floors);
      return { ...marker, floors: floors.length ? floors : [mainFloor] };
    });
  }, [markers, config, mainFloor]);

  useEffect(() => {
    const created = L.map(container.current!, {
      crs: createCrs(config, chosenTurn),
      minZoom: 0,
      maxZoom: config.maxZoom,
      zoomControl: false,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
    });
    created.attributionControl.setPrefix(false);
    created.fitBounds(boundsToLatLng(config.bounds));
    wholeMap.current = created.getZoom();
    if (lastView.current) created.setView(lastView.current.center, lastView.current.zoom, { animate: false });
    setZoom(created.getZoom());
    created.on("zoomend", () => setZoom(created.getZoom()));
    const resized = new ResizeObserver(() => {
      // A map that is shown whole stays whole when the list is folded away or the window changes.
      const wasWhole = created.getZoom() <= wholeMap.current;
      created.invalidateSize();
      const whole = L.latLngBounds(boundsToLatLng(config.bounds));
      wholeMap.current = created.getBoundsZoom(whole);
      if (wasWhole) created.fitBounds(whole, { animate: false });
    });
    resized.observe(container.current!);
    setShown({ map: created, quarters: chosenTurn });
    let current = true;
    if (config.drawing) void loadDrawing(config.drawing.file).then((text) => current && setSvg(text));
    return () => {
      current = false;
      lastView.current = created.getZoom() > wholeMap.current ? { center: created.getCenter(), zoom: created.getZoom() } : null;
      resized.disconnect();
      // Leaflet would otherwise finish a running zoom on the removed map, which fails.
      (created as unknown as { _animatingZoom: boolean })._animatingZoom = false;
      created.remove();
      setShown({ map: null, quarters: 0 });
    };
  }, [config, chosenTurn]);

  // The chosen floor is drawn over a faded main level.
  useEffect(() => {
    const { drawing } = config;
    if (!map || !svg || !drawing || view !== "drawing") return;
    const upper = config.floors.find(({ name }) => name === floor);
    const attribution = DRAWING_CREDIT.replace("{author}", drawing.author);
    const urls = [floorImage(svg, drawing.group, quarters), ...(upper?.group ? [floorImage(svg, upper.group, quarters)] : [])];
    const images = urls.map((url, index) =>
      L.imageOverlay(url, boundsToLatLng(drawing.bounds), { opacity: index === 0 && upper ? 0.35 : 1, attribution }).addTo(map),
    );
    return () => {
      for (const image of images) image.remove();
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, [map, svg, floor, config, view, quarters]);

  useEffect(() => {
    const { tiles } = config;
    if (!map || !tiles || view !== "satellite") return;
    const upper = config.floors.find(({ name }) => name === floor);
    const urls = [tiles.url, ...(upper?.tiles ? [upper.tiles] : [])];
    let loaded = false;
    const layers = urls.map((url, index) =>
      new TurnedTiles(quarters, url, {
        tileSize: tiles.size,
        bounds: tileBounds(config, tiles.size),
        minNativeZoom: config.minZoom,
        opacity: index === 0 && upper ? 0.35 : 1,
        attribution: SATELLITE_CREDIT,
      })
        .on("tileload", () => {
          loaded = true;
          setUnreachable(false);
        })
        // Tiles in empty corners can be missing. It is only a problem when none of them load.
        .on("load", () => setUnreachable(!loaded))
        .addTo(map),
    );
    return () => {
      for (const layer of layers) layer.remove();
      setUnreachable(false);
    };
  }, [map, floor, config, view, attempt, quarters]);

  // Pins and names are laid out again for every zoom level, because that decides what overlaps.
  useEffect(() => {
    if (!map) return;
    const layer = L.layerGroup();
    const closeUp = zoom >= wholeMap.current + CLOSE_UP;
    // Everything that does not belong to the chosen quest or item steps back.
    const alone = selected !== null && !placed.some(({ kind, refs }) => FIXED.has(kind) && refs.includes(selected));
    const shown = placed
      .map((marker): Shown => {
        const highlighted = selected !== null && marker.refs.includes(selected);
        const { x, y } = map.project(toLatLng(marker.position), zoom);
        // Pins on other floors shrink to dots.
        const minor = !highlighted && !marker.floors.includes(floor) && !FIXED.has(marker.kind);
        return { ...marker, x, y, highlighted, minor, dimmed: alone && !highlighted };
      })
      .filter(({ kind, highlighted }) => highlighted || !hidden.has(kind));
    const rank = (marker: Shown) => (marker.minor ? KINDS.length : 0) + KINDS.findIndex(({ kind }) => kind === marker.kind);
    shown.sort((a, b) => rank(a) - rank(b));

    // A selection is never hidden inside a group with something else.
    const groups = [true, false].flatMap((highlighted) =>
      groupNearby(
        shown.filter((marker) => marker.highlighted === highlighted),
        PIN_HEIGHT + 4,
      ),
    );
    const obstacles: Box[] = [];
    const pins = groups.map((group) => {
      const [first] = group;
      const chips = chipsOf(group, numbers, selected);
      const [width, height] = first.minor ? [DOT_SIZE, DOT_SIZE] : [chips.reduce((sum, chip) => sum + chip.width, 0), PIN_HEIGHT];
      obstacles.push({ x: first.x - width / 2, y: first.y - height / 2, width, height });
      const pin = createPin(group, chips, [width, height], floor, numbers, onSelect);
      const refs = [...new Set(group.flatMap((marker) => marker.refs))];
      pin.marker.on("mouseover", () => onHover(refs)).on("mouseout", () => onHover(NO_REFS));
      layer.addLayer(pin.marker);
      pinsShown.current.push({ ...pin, refs });
      for (const { outline, minor, dimmed, refs } of group) {
        if (outline.length < 3 || minor) continue;
        const number = numbersOf(refs, numbers, selected)[0];
        layer.addLayer(L.polygon(outline.map(toLatLng), { className: `zone ${number === undefined ? "" : questColour(number)} ${dimmed ? "dimmed" : ""}`, interactive: false }));
      }
      return { group, width };
    });

    // Names go to the right of their pin, unless they would leave the map there.
    const edge = Math.max(...boundsToLatLng(config.bounds).map((corner) => map.project(corner, zoom).x));
    const isNamed = ({ minor, dimmed, highlighted, kind }: Shown) => !minor && (highlighted || (closeUp && !dimmed) || FIXED.has(kind));
    const names = pins
      .filter(({ group: [first] }) => isNamed(first))
      .map(({ group: [first, ...others], width: pinWidth }) => {
        const name = [...new Set([first, ...others.filter(isNamed)].map((marker) => pinName(marker, floor, selected)))].join(", ");
        const width = Math.min(textWidth(name, 11), MAX_NAME_WIDTH) + 8;
        const spot = (side: "left" | "right") => {
          const away = pinWidth / 2 + 4;
          return {
            box: { x: side === "right" ? first.x + away : first.x - away - width, y: first.y - 9, width, height: 18 },
            layer: createPinName(first, name, side, away),
          };
        };
        const right = spot("right");
        // Moving to a selection leaves room on the right only.
        if (first.highlighted) return { spots: [right] };
        const left = spot("left");
        return { spots: right.box.x + width > edge ? [left, right] : [right, left] };
      });
    const places = hidden.has("labels")
      ? []
      : config.labels
          .filter(({ size = 100 }) => closeUp || size >= SMALL_LABEL)
          .sort((a, b) => (b.size ?? 100) - (a.size ?? 100))
          .map((label) => {
            const { x, y } = map.project(labelSpot(label), zoom);
            const size = labelSize(label);
            const angle = labelAngle(label, quarters);
            return { spots: [{ box: textBox(x, y, textWidth(label.text, size), size * 1.3, angle), layer: createLabel(label, angle) }] };
          });
    for (const name of withoutOverlaps([...names, ...places], obstacles)) layer.addLayer(name.layer);

    layer.addTo(map);
    return () => {
      layer.remove();
      pinsShown.current = [];
      onHover(NO_REFS); // The mouse does not leave a pin that is taken away.
    };
  }, [map, zoom, placed, numbers, selected, floor, hidden, config, quarters, onHover]);

  useEffect(() => {
    for (const { marker, refs, offset } of pinsShown.current) {
      const lit = refs.some((ref) => hovered.includes(ref));
      marker.getElement()?.classList.toggle("lit", lit);
      marker.setZIndexOffset(lit ? LIT_OFFSET : offset);
    }
  }, [hovered]);

  // How far the map can be dragged. A few extracts are well outside it, and have to stay within reach.
  useEffect(() => {
    const reach = L.latLngBounds(boundsToLatLng(config.bounds));
    for (const { position } of placed) reach.extend(toLatLng(position));
    map?.setMaxBounds(reach.pad(0.5));
  }, [map, placed, config]);

  // Selecting something moves the map to its markers, and letting go of it shows the whole map and the earlier floor again. The first one decides the floor: doors come before key spawns.
  const [focusing, setFocusing] = useState(0);
  const latest = useRef(placed);
  latest.current = placed;
  /** The floor before anything was selected, or null while nothing is. */
  const earlierFloor = useRef<string | null>(null);
  useEffect(() => {
    if (!map) return;
    const targets = latest.current.filter((marker) => selected !== null && marker.refs.includes(selected));
    let bounds = L.latLngBounds(targets.map((marker) => toLatLng(marker.position)));
    // Leaves room for the names beside the pins, but never more than half of a small map.
    const { x: width, y: height } = map.getSize();
    const side = Math.min(80, height / 4);
    let options: L.FitBoundsOptions = { paddingTopLeft: [Math.min(80, width * 0.15), side], paddingBottomRight: [Math.min(270, width * 0.35), side], maxZoom: config.maxZoom - 1.5 };
    if (targets.length > 0) {
      const { floors } = targets[0]!;
      earlierFloor.current ??= floor;
      setFloor((shown) => (floors.includes(shown) ? shown : floors[0]!));
    } else if (earlierFloor.current !== null) {
      setFloor(earlierFloor.current);
      earlierFloor.current = null;
      bounds = L.latLngBounds(boundsToLatLng(config.bounds));
      options = {};
    } else return;
    const show = () => {
      // Leaflet ignores a move while it is still zooming to the previous one.
      if ((map as unknown as { _animatingZoom: boolean })._animatingZoom) return void map.once("moveend", show);
      map.fitBounds(bounds, options);
    };
    show();
    return () => void map.off("moveend", show);
  }, [map, selected, config, focusing]);

  const shownFloor = config.floors.find(({ name }) => name === floor);
  const toggle = (name: string) =>
    setHidden((shown) => {
      const next = new Set(shown);
      if (!next.delete(name)) next.add(name);
      localStorage.setItem(LAYERS_KEY, JSON.stringify([...next]));
      return next;
    });
  const rotateMap = (by: number) => {
    const next = (chosenTurn + by + 4) % 4;
    localStorage.setItem(turnKey(config), String(next));
    setChosenTurn(next);
  };
  const tool = (icon: IconName, name: string, act: () => void, { pressed, disabled }: { pressed?: boolean; disabled?: boolean } = {}) => (
    <button className="icon-button" aria-label={name} title={name} aria-pressed={pressed} disabled={disabled} onClick={act}>
      <Icon name={icon} />
    </button>
  );
  const layerBox = ({ kind, name }: (typeof KINDS)[number]) => (
    <label key={kind} className="filter">
      <input type="checkbox" checked={!hidden.has(kind)} onChange={() => toggle(kind)} />
      <Chip kind={kind} />
      {name} <span className="muted">{placed.filter((marker) => marker.kind === kind).length}</span>
    </label>
  );

  return (
    <div className="panel map-pane">
      <div className="map-tools" role="toolbar" aria-label="Map">
        {tool("sidebar", sidebar ? "Hide the list" : "Show the list", () => onSidebar(!sidebar), { pressed: sidebar })}
        <p className="map-hint muted">{numbers.size > 0 && "Numbers and colours match the quest list."}</p>
        {config.drawing && config.tiles && (
          <div className="views" role="group" aria-label="Map style">
            {(["drawing", "satellite"] as const).map((name) => (
              <button
                key={name}
                aria-pressed={view === name}
                onClick={() => {
                  setView(name);
                  localStorage.setItem(viewKey(config), name);
                }}
              >
                {name}
              </button>
            ))}
          </div>
        )}
        {config.floors.length > 0 && (
          <label>
            Floor
            <select value={floor} onChange={(event) => setFloor(event.target.value)}>
              {[mainFloor, ...config.floors.map(({ name }) => name)].map((name) => (
                <option key={name} value={name}>
                  {name} ({placed.filter((marker) => marker.floors.includes(name) && !hidden.has(marker.kind)).length})
                </option>
              ))}
            </select>
          </label>
        )}
        <button popoverTarget="map-layers">Layers</button>
        <div className="tools" role="group" aria-label="Zoom">
          {tool("minus", "Zoom out", () => map?.zoomOut(), { disabled: zoom <= 0 })}
          {tool("plus", "Zoom in", () => map?.zoomIn(), { disabled: zoom >= config.maxZoom })}
          {tool("whole", "Show the whole map", () => map?.fitBounds(boundsToLatLng(config.bounds)))}
        </div>
        <div className="tools" role="group" aria-label="Rotate map">
          {tool("turnLeft", "Rotate left", () => rotateMap(-1))}
          {tool("turnRight", "Rotate right", () => rotateMap(1))}
        </div>
        <div id="map-layers" popover="auto" className="layers">
          <h3>Your quests</h3>
          {KINDS.filter(({ kind }) => !FIXED.has(kind)).map(layerBox)}
          <p className="muted">Key and item spawns of a quest always show when you click it.</p>
          <h3>The map</h3>
          {KINDS.filter(({ kind }) => FIXED.has(kind)).map(layerBox)}
          {config.labels.length > 0 && (
            <label className="filter">
              <input type="checkbox" checked={!hidden.has("labels")} onChange={() => toggle("labels")} /> Place names
            </label>
          )}
          {config.floors.length > 0 && <p className="muted">A small dot is on another floor.</p>}
        </div>
      </div>
      <div className="map-box">
        <div ref={container} className="map" />
        {selected !== null && (
          <div className="focus">
            {numbers.has(selected) && <Chip number={numbers.get(selected)} />}
            <strong>{selectedName}</strong>
            <button title="Bring its places back into view" onClick={() => setFocusing(focusing + 1)}>
              <Icon name="target" /> {selected.startsWith(questRef("")) ? "Focus quest" : "Focus"}
            </button>
            <button onClick={() => onSelect(null)}>Show all quests</button>
          </div>
        )}
      </div>
      {unreachable ? (
        <p className="map-note">
          The satellite map could not be loaded from tarkov.dev. <button onClick={() => setAttempt(attempt + 1)}>Try again</button>
        </p>
      ) : (
        shownFloor &&
        !(view === "drawing" ? shownFloor.group : shownFloor.tiles) && (
          <p className="map-note">This floor has no {view === "drawing" ? "drawing" : "satellite picture"}. Its markers are shown over the main level.</p>
        )
      )}
    </div>
  );
}

const EDGE = 0.01;
/** The part of the map that has tiles: at zoom 0 one tile, starting at pixel 0, 0, holds everything. The edge is left out, or Leaflet asks for the tiles beyond it. */
function tileBounds(config: MapConfig, size: number): L.LatLngBounds {
  const crs = createCrs(config);
  const square = L.latLngBounds(crs.pointToLatLng(L.point(EDGE, EDGE), 0), crs.pointToLatLng(L.point(size - EDGE, size - EDGE), 0));
  const map = L.latLngBounds(boundsToLatLng(config.bounds));
  return L.latLngBounds(
    [Math.max(square.getSouth(), map.getSouth()), Math.max(square.getWest(), map.getWest())],
    [Math.min(square.getNorth(), map.getNorth()), Math.min(square.getEast(), map.getEast())],
  );
}

function createCrs(config: MapConfig, quarters = 0): L.CRS {
  return L.Util.extend({}, L.CRS.Simple, {
    // The projection already gives pixels.
    transformation: new L.Transformation(1, 0, 1, 0),
    projection: L.Util.extend({}, L.Projection.LonLat, {
      project: ({ lat, lng }: L.LatLng) => {
        const { x, y } = toPixel({ x: lng, z: lat }, config, quarters);
        return new L.Point(x, y);
      },
      unproject: (point: L.Point) => L.latLng(toLatLng(fromPixel(point, config, quarters))),
    }),
  }) as L.CRS;
}

/** Tiles for a turned map: each place in the grid gets the tile that belongs there, turned as well. */
class TurnedTiles extends L.TileLayer {
  constructor(
    private quarters: number,
    url: string,
    options: L.TileLayerOptions,
  ) {
    super(url, options);
  }

  override getTileUrl(coords: L.Coords): string {
    const { x, y } = turnedTile(coords, this.quarters);
    return super.getTileUrl(Object.assign(L.point(x, y), { z: coords.z }) as L.Coords);
  }

  override createTile(coords: L.Coords, done: L.DoneCallback): HTMLElement {
    const image = super.createTile(coords, done);
    if (this.quarters === 0) return image;
    // Leaflet moves the tile itself, so the picture is turned inside a box.
    const box = document.createElement("div");
    image.className = "turned-tile";
    image.style.transform = `rotate(${this.quarters * 90}deg)`;
    box.append(image);
    return box;
  }
}

type Shown = MapMarker & { floors: string[]; x: number; y: number; highlighted: boolean; minor: boolean; dimmed: boolean };

/** Above every other pin and name. */
const LIT_OFFSET = 3000;
/** A pin on the map, and how far it is normally raised above the others. */
interface Pin {
  marker: L.Marker;
  offset: number;
  refs: readonly string[];
}

/** What a selected entry is called is clear from the checklist, so its pins say what is there. A quest has different things to name. */
function pinName({ kind, title, details, highlighted, floors }: Shown, floor: string, selected: string | null): string {
  if (!highlighted) return title;
  const name = kind === "questItem" || FIXED.has(kind) || (kind !== "objective" && selected?.startsWith(questRef(""))) ? title : (details[0] ?? title);
  return floors.includes(floor) ? name : `${name} (${floors.join(" or ")})`;
}

const MAX_NAME_WIDTH = 230;
let measure: CanvasRenderingContext2D | null = null;
function textWidth(value: string, size: number): number {
  measure ??= document.createElement("canvas").getContext("2d")!;
  measure.font = `600 ${size}px "Chakra Petch", Bahnschrift, sans-serif`;
  return measure.measureText(value).width;
}

interface PinChip {
  html: string;
  width: number;
}

/** The numbers of the quests a marker belongs to. Picking one quest leaves out the others. */
function numbersOf(refs: string[], numbers: ReadonlyMap<string, number>, selected: string | null): number[] {
  const chosen = selected === null ? undefined : numbers.get(selected);
  if (chosen !== undefined && refs.includes(selected!)) return [chosen];
  return [...new Set(refs.flatMap((ref) => numbers.get(ref) ?? []))].sort((a, b) => a - b);
}

/** What a pin shows: the number of every quest there, and an icon where it is something else than an objective. */
function chipsOf(group: Shown[], numbers: ReadonlyMap<string, number>, selected: string | null): PinChip[] {
  const chips = new Map<string, PinChip>();
  // The first kind is the most important one, so an objective wins over a key for the same quest.
  for (const { kind, refs } of group) {
    const quests = numbersOf(refs, numbers, selected);
    if (quests.length === 0 && !chips.has(kind)) chips.set(kind, { html: chipHtml({ kind }), width: CHIP_WIDTH });
    for (const number of quests) {
      if (chips.has(String(number))) continue;
      const plain = kind === "objective";
      chips.set(String(number), { html: chipHtml({ number, kind: plain ? undefined : kind }), width: plain ? CHIP_WIDTH : WIDE_CHIP_WIDTH });
    }
  }
  const all = [...chips.values()];
  if (all.length <= MAX_CHIPS) return all;
  return [...all.slice(0, MAX_CHIPS - 1), { html: `<span class="chip">+${all.length - MAX_CHIPS + 1}</span>`, width: CHIP_WIDTH }];
}

/** One pin for everything at about the same spot. Clicking it lists what is there. */
function createPin(
  group: [Shown, ...Shown[]],
  chips: PinChip[],
  size: [number, number],
  floor: string,
  numbers: ReadonlyMap<string, number>,
  onSelect: (ref: string) => void,
): Omit<Pin, "refs"> {
  const [first] = group;
  const title = [...new Set(group.map((marker) => marker.title))].join(", ");
  const elsewhere = first.floors.includes(floor) ? "" : ` (${first.floors.join(" or ")})`;
  const number = numbersOf(first.refs, numbers, null)[0];
  const offset = first.highlighted ? 1000 : first.minor ? -1000 : FIXED.has(first.kind) ? -500 : 0;
  const looks = [first.kind, first.highlighted && "highlighted", first.dimmed && "dimmed", first.minor && "minor", first.minor && number !== undefined && questColour(number)];
  const marker = L.marker(toLatLng(first.position), {
    icon: L.divIcon({
      className: `pin ${looks.filter(Boolean).join(" ")}`,
      html: first.minor ? "" : chips.map(({ html }) => html).join(""),
      iconSize: size,
    }),
    alt: title,
    zIndexOffset: offset,
  })
    .bindTooltip(text(title + elsewhere), { direction: "top", offset: [0, -PIN_HEIGHT / 2] })
    .bindPopup(popup(group, numbers, onSelect), { maxHeight: 260 });
  return { marker, offset };
}

function createPinName(marker: Shown, name: string, side: "left" | "right", away: number): L.Layer {
  const span = text(name);
  span.style[side === "right" ? "left" : "right"] = `${away}px`;
  const icon = L.divIcon({ className: `pin-name ${marker.kind} ${marker.dimmed ? "dimmed" : ""}`, html: span, iconSize: [0, 0] });
  return L.marker(toLatLng(marker.position), { icon, interactive: false, keyboard: false, zIndexOffset: 900 });
}

function popup(group: Shown[], numbers: ReadonlyMap<string, number>, onSelect: (ref: string) => void): HTMLElement {
  const box = document.createElement("div");
  for (const marker of group) {
    const section = document.createElement("section");
    const marks = document.createElement("div");
    marks.className = "marks";
    if (FIXED.has(marker.kind)) marks.innerHTML = chipHtml({ kind: marker.kind });
    for (const ref of new Set(marker.refs)) {
      const number = numbers.get(ref);
      if (number === undefined) continue;
      const pick = document.createElement("button");
      pick.title = "Show only this quest";
      pick.innerHTML = chipHtml({ number });
      pick.addEventListener("click", () => onSelect(ref));
      marks.append(pick);
    }
    const words = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = marker.title;
    words.append(title);
    for (const line of [...marker.details, marker.floors.join(" or ")]) {
      const row = document.createElement("p");
      row.textContent = line;
      words.append(row);
    }
    section.append(marks, words);
    box.append(section);
  }
  return box;
}

/** Text from tarkov.dev is never treated as HTML. */
function text(value: string): HTMLElement {
  const span = document.createElement("span");
  span.textContent = value;
  return span;
}

type Label = MapConfig["labels"][number];
const labelSpot = ({ position: [x = 0, z = 0] }: Label) => L.latLng(z, x);
const labelSize = ({ size = 100 }: Label) => Math.max(10, Math.round((12 * size) / 100));

const STREET = /\b(St|Ave)\.$/;
/** Names that follow a street turn with the map. The others stay level. */
const labelAngle = ({ text, rotation = 0 }: Label, quarters: number) => (rotation || STREET.test(text) ? turnedAngle(rotation, quarters) : 0);

function createLabel(label: Label, angle: number): L.Layer {
  const span = text(label.text);
  span.style.transform = `translate(-50%, -50%) rotate(${angle}deg)`;
  span.style.fontSize = `${labelSize(label)}px`;
  return L.marker(labelSpot(label), {
    icon: L.divIcon({ className: "map-label", html: span, iconSize: [0, 0] }),
    interactive: false,
    keyboard: false,
    zIndexOffset: -2000,
  });
}

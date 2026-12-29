import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { groupNearby, textBox, withoutOverlaps, type Box } from "../shared/map-layout";
import { boundsToLatLng, floorsAt, rotate, toLatLng, type MapConfig } from "../shared/map-geometry";
import { questRef, type MapMarker, type MarkerKind } from "../shared/markers";
import { floorImage, loadDrawing } from "./map-drawing";

interface Props {
  config: MapConfig;
  markers: MapMarker[];
  /** Markers with this ref are highlighted. */
  selected: string | null;
}

const EXIT = "M13 4H5v16h8M10 12h11M17 8l4 4-4 4";
/** Most important first: where pins overlap, the first kind is the one shown. The icons are flag, magnifier, padlock, exit, exit, skull, key and box. */
const KINDS: { kind: MarkerKind; name: string; icon: string }[] = [
  { kind: "objective", name: "Objectives", icon: "M7 21V4h11l-3 4 3 4H7" },
  { kind: "questItem", name: "Quest items", icon: "M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM14.5 14.5 21 21" },
  { kind: "door", name: "Locked doors", icon: "M5 11h14v9H5zM8 11V8a4 4 0 0 1 8 0v3" },
  { kind: "extract", name: "Extracts", icon: EXIT },
  { kind: "scavExtract", name: "Scav-only extracts", icon: EXIT },
  { kind: "boss", name: "Bosses", icon: "M7 17a7.5 7.5 0 1 1 10 0v3H7zM9.5 11.5v.1M14.5 11.5v.1M12 20v-3" },
  { kind: "keySpawn", name: "Key spawns", icon: "M7 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM11 12h10M17 12v4M21 12v3" },
  { kind: "itemSpawn", name: "Item spawns", icon: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8" },
];
/** Shown on every floor and with their names, because they matter in every raid. */
const ALWAYS_CLEAR: ReadonlySet<MarkerKind> = new Set(["extract", "scavExtract", "boss"]);
const iconOf = (kind: MarkerKind) => KINDS.find((entry) => entry.kind === kind)!.icon;
const PIN_SIZE = 26;
const DOT_SIZE = 12;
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

export function MapPane({ config, markers, selected }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const [svg, setSvg] = useState("");
  const mainFloor = config.mainFloor ?? "Main level";
  const [floor, setFloor] = useState(mainFloor);
  const [view, setView] = useState(() => savedView(config));
  const [unreachable, setUnreachable] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [zoom, setZoom] = useState(0);
  const wholeMap = useRef(0);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set(["scavExtract"]));

  const placed = useMemo(() => {
    return markers.map((marker) => {
      const floors = floorsAt(marker.position, config.floors);
      return { ...marker, floors: floors.length ? floors : [mainFloor] };
    });
  }, [markers, config, mainFloor]);

  useEffect(() => {
    const created = L.map(container.current!, {
      crs: createCrs(config),
      minZoom: 0,
      maxZoom: config.maxZoom,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
    });
    created.attributionControl.setPrefix(false);
    created.fitBounds(boundsToLatLng(config.bounds));
    wholeMap.current = created.getZoom();
    setZoom(created.getZoom());
    created.on("zoomend", () => setZoom(created.getZoom()));
    const resized = new ResizeObserver(() => created.invalidateSize());
    resized.observe(container.current!);
    setMap(created);
    let current = true;
    if (config.drawing) void loadDrawing(config.drawing.file).then((text) => current && setSvg(text));
    return () => {
      current = false;
      resized.disconnect();
      // Leaflet would otherwise finish a running zoom on the removed map, which fails.
      (created as unknown as { _animatingZoom: boolean })._animatingZoom = false;
      created.remove();
      setMap(null);
    };
  }, [config]);

  // The chosen floor is drawn over a faded main level.
  useEffect(() => {
    const { drawing } = config;
    if (!map || !svg || !drawing || view !== "drawing") return;
    const upper = config.floors.find(({ name }) => name === floor);
    const attribution = DRAWING_CREDIT.replace("{author}", drawing.author);
    const urls = [floorImage(svg, drawing.group), ...(upper?.group ? [floorImage(svg, upper.group)] : [])];
    const images = urls.map((url, index) =>
      L.imageOverlay(url, boundsToLatLng(drawing.bounds), { opacity: index === 0 && upper ? 0.35 : 1, attribution }).addTo(map),
    );
    return () => {
      for (const image of images) image.remove();
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, [map, svg, floor, config, view]);

  useEffect(() => {
    const { tiles } = config;
    if (!map || !tiles || view !== "satellite") return;
    const upper = config.floors.find(({ name }) => name === floor);
    const urls = [tiles.url, ...(upper?.tiles ? [upper.tiles] : [])];
    let loaded = false;
    const layers = urls.map((url, index) =>
      L.tileLayer(url, {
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
  }, [map, floor, config, view, attempt]);

  // Pins and names are laid out again for every zoom level, because that decides what overlaps.
  useEffect(() => {
    if (!map) return;
    const layer = L.layerGroup();
    const closeUp = zoom >= wholeMap.current + CLOSE_UP;
    const shown = placed
      .map((marker) => {
        const highlighted = selected !== null && marker.refs.includes(selected);
        const { x, y } = map.project(toLatLng(marker.position), zoom);
        // Pins on other floors, and everything that is not selected, shrink to dots.
        return { ...marker, x, y, highlighted, minor: selected === null ? !marker.floors.includes(floor) && !ALWAYS_CLEAR.has(marker.kind) : !highlighted };
      })
      .filter((marker) => marker.highlighted || !hidden.has(marker.kind));
    const rank = (marker: Shown) => (marker.minor ? KINDS.length : 0) + KINDS.findIndex(({ kind }) => kind === marker.kind);
    shown.sort((a, b) => rank(a) - rank(b));

    // A selection is never hidden inside a group with something else.
    const groups = [true, false].flatMap((highlighted) =>
      groupNearby(
        shown.filter((marker) => marker.highlighted === highlighted),
        PIN_SIZE,
      ),
    );
    const obstacles: Box[] = [];
    for (const group of groups) {
      const [first] = group;
      const size = first.minor ? DOT_SIZE : PIN_SIZE;
      obstacles.push({ x: first.x - size / 2, y: first.y - size / 2, width: size, height: size });
      layer.addLayer(createPin(group, floor));
      for (const { outline, minor, highlighted } of group) {
        if (outline.length < 3 || minor) continue;
        layer.addLayer(L.polygon(outline.map(toLatLng), { className: highlighted ? "zone highlighted" : "zone", interactive: false }));
      }
    }

    // Names go to the right of their pin, unless they would leave the map there.
    const edge = Math.max(...boundsToLatLng(config.bounds).map((corner) => map.project(corner, zoom).x));
    const names = groups
      .filter(([first]) => !first.minor && (first.highlighted || closeUp || ALWAYS_CLEAR.has(first.kind)))
      .map(([first, ...others]) => {
        const name = [...new Set([first, ...others].map((marker) => pinName(marker, floor, selected)))].join(", ");
        const width = Math.min(textWidth(name, 11), MAX_NAME_WIDTH) + 8;
        const spot = (side: "left" | "right") => {
          const x = side === "right" ? first.x + PIN_SIZE / 2 + 5 : first.x - PIN_SIZE / 2 - 5 - width;
          return { box: { x, y: first.y - 9, width, height: 18 }, layer: createPinName(first, name, side) };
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
            return { spots: [{ box: textBox(x, y, textWidth(label.text, size), size * 1.3, label.rotation ?? 0), layer: createLabel(label) }] };
          });
    for (const name of withoutOverlaps([...names, ...places], obstacles)) layer.addLayer(name.layer);

    layer.addTo(map);
    return () => void layer.remove();
  }, [map, zoom, placed, selected, floor, hidden, config]);

  // How far the map can be dragged. A few extracts are well outside it, and have to stay within reach.
  useEffect(() => {
    const reach = L.latLngBounds(boundsToLatLng(config.bounds));
    for (const { position } of placed) reach.extend(toLatLng(position));
    map?.setMaxBounds(reach.pad(0.5));
  }, [map, placed, config]);

  // Selecting something moves the map to its markers. The first one decides the floor: doors come before key spawns.
  const latest = useRef(placed);
  latest.current = placed;
  useEffect(() => {
    const targets = latest.current.filter((marker) => selected !== null && marker.refs.includes(selected));
    if (!map || targets.length === 0) return;
    const { floors } = targets[0]!;
    setFloor((shown) => (floors.includes(shown) ? shown : floors[0]!));
    const bounds = L.latLngBounds(targets.map((marker) => toLatLng(marker.position)));
    const show = () => {
      // Leaflet ignores a move while it is still zooming to the previous one.
      if ((map as unknown as { _animatingZoom: boolean })._animatingZoom) return void map.once("moveend", show);
      map.fitBounds(bounds, { paddingTopLeft: [80, 80], paddingBottomRight: [270, 80], maxZoom: config.maxZoom - 1.5 });
    };
    show();
    return () => void map.off("moveend", show);
  }, [map, selected, config]);

  const shownFloor = config.floors.find(({ name }) => name === floor);
  const toggle = (name: string) =>
    setHidden((shown) => {
      const next = new Set(shown);
      if (!next.delete(name)) next.add(name);
      return next;
    });

  return (
    <div className="panel map-pane">
      <div className="map-tools">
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
        {KINDS.map(({ kind, name, icon }) => (
          <label key={kind} className="filter">
            <input type="checkbox" checked={!hidden.has(kind)} onChange={() => toggle(kind)} />
            <span className={`pin ${kind}`}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={icon} />
              </svg>
            </span>{" "}
            {name} <span className="muted">{placed.filter((marker) => marker.kind === kind).length}</span>
          </label>
        ))}
        {config.labels.length > 0 && (
          <label className="filter">
            <input type="checkbox" checked={!hidden.has("labels")} onChange={() => toggle("labels")} /> Place names
          </label>
        )}
        {config.floors.length > 0 && (
          <span className="muted other-floors">
            <span className="pin minor" /> Small dot: {selected === null ? "other floor" : "not selected"}
          </span>
        )}
      </div>
      <div ref={container} className="map" />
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

function createCrs({ transform: [scaleX, marginX, scaleY, marginY], rotation }: MapConfig): L.CRS {
  return L.Util.extend({}, L.CRS.Simple, {
    transformation: new L.Transformation(scaleX, marginX, -scaleY, marginY),
    projection: L.Util.extend({}, L.Projection.LonLat, {
      project: ({ lat, lng }: L.LatLng) => {
        const turned = rotate(lat, lng, rotation);
        return new L.Point(turned.lng, turned.lat);
      },
      unproject: ({ x, y }: L.Point) => {
        const turned = rotate(y, x, -rotation);
        return new L.LatLng(turned.lat, turned.lng);
      },
    }),
  }) as L.CRS;
}

type Shown = MapMarker & { floors: string[]; x: number; y: number; highlighted: boolean; minor: boolean };

/** What a selected entry is called is clear from the checklist, so its pins say what is there. A quest has different things to name. */
function pinName({ kind, title, details, highlighted, floors }: Shown, floor: string, selected: string | null): string {
  if (!highlighted) return title;
  const name = kind === "questItem" || ALWAYS_CLEAR.has(kind) || (kind !== "objective" && selected?.startsWith(questRef(""))) ? title : (details[0] ?? title);
  return floors.includes(floor) ? name : `${name} (${floors.join(" or ")})`;
}

const MAX_NAME_WIDTH = 230;
let measure: CanvasRenderingContext2D | null = null;
function textWidth(value: string, size: number): number {
  measure ??= document.createElement("canvas").getContext("2d")!;
  measure.font = `600 ${size}px "Chakra Petch", Bahnschrift, sans-serif`;
  return measure.measureText(value).width;
}

/** One pin for everything at about the same spot. Clicking it lists what is there. */
function createPin(group: [Shown, ...Shown[]], floor: string): L.Layer {
  const [first] = group;
  const size = first.minor ? DOT_SIZE : PIN_SIZE;
  const title = [...new Set(group.map((marker) => marker.title))].join(", ");
  const elsewhere = first.floors.includes(floor) ? "" : ` (${first.floors.join(" or ")})`;
  return L.marker(toLatLng(first.position), {
    icon: L.divIcon({
      className: `pin ${first.kind} ${first.highlighted ? "highlighted" : ""} ${first.minor ? "minor" : ""}`,
      html: first.minor ? "" : `${iconSvg(first.kind)}${group.length > 1 ? `<b>${group.length}</b>` : ""}`,
      iconSize: [size, size],
    }),
    alt: title,
    zIndexOffset: first.highlighted ? 1000 : first.minor ? -1000 : 0,
  })
    .bindTooltip(text(title + elsewhere))
    .bindPopup(popup(group), { maxHeight: 260 });
}

const iconSvg = (kind: MarkerKind) => `<svg viewBox="0 0 24 24"><path d="${iconOf(kind)}"/></svg>`;

function createPinName(marker: Shown, name: string, side: "left" | "right"): L.Layer {
  const icon = L.divIcon({ className: `pin-name ${side}`, html: text(name), iconSize: [0, 0] });
  return L.marker(toLatLng(marker.position), { icon, interactive: false, keyboard: false, zIndexOffset: 900 });
}

function popup(group: Shown[]): HTMLElement {
  const box = document.createElement("div");
  for (const marker of group) {
    const section = document.createElement("section");
    const icon = document.createElement("span");
    icon.className = `pin ${marker.kind}`;
    icon.innerHTML = iconSvg(marker.kind);
    const words = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = marker.title;
    words.append(title);
    for (const line of [...marker.details, marker.floors.join(" or ")]) {
      const row = document.createElement("p");
      row.textContent = line;
      words.append(row);
    }
    section.append(icon, words);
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

function createLabel(label: Label): L.Layer {
  const span = text(label.text);
  span.style.transform = `translate(-50%, -50%) rotate(${label.rotation ?? 0}deg)`;
  span.style.fontSize = `${labelSize(label)}px`;
  return L.marker(labelSpot(label), {
    icon: L.divIcon({ className: "map-label", html: span, iconSize: [0, 0] }),
    interactive: false,
    keyboard: false,
    zIndexOffset: -2000,
  });
}

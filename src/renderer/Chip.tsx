import type { MarkerKind } from "../shared/markers";

const EXIT = "M13 4H5v16h8M10 12h11M17 8l4 4-4 4";
/** What a pin can stand for, most important first. The icons are flag, magnifier, padlock, exit, exit, skull, key and box. */
export const KINDS: { kind: MarkerKind; name: string; icon: string }[] = [
  { kind: "objective", name: "Objectives", icon: "M7 21V4h11l-3 4 3 4H7" },
  { kind: "questItem", name: "Quest items", icon: "M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM14.5 14.5 21 21" },
  { kind: "door", name: "Locked doors", icon: "M5 11h14v9H5zM8 11V8a4 4 0 0 1 8 0v3" },
  { kind: "extract", name: "Extracts", icon: EXIT },
  { kind: "scavExtract", name: "Scav-only extracts", icon: EXIT },
  { kind: "boss", name: "Bosses", icon: "M7 17a7.5 7.5 0 1 1 10 0v3H7zM9.5 11.5v.1M14.5 11.5v.1M12 20v-3" },
  { kind: "keySpawn", name: "Key spawns", icon: "M7 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM11 12h10M17 12v4M21 12v3" },
  { kind: "itemSpawn", name: "Item spawns", icon: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8" },
];
/** The same on every map visit, whatever quests are active. */
export const FIXED: ReadonlySet<MarkerKind> = new Set(["extract", "scavExtract", "boss"]);

/** Quests with the same colour still have different numbers. */
const COLOURS = 10;
export const questColour = (number: number) => `quest-${number % COLOURS}`;

interface Props {
  /** The quest's number in the list. */
  number?: number | undefined;
  /** Left out for objectives of a quest, which only show its number. */
  kind?: MarkerKind | undefined;
}

const looks = ({ number, kind }: Props) => `chip ${number === undefined ? (kind ?? "") : questColour(number)}`;
const iconOf = (kind: MarkerKind) => KINDS.find((entry) => entry.kind === kind)!.icon;

/** The mark of a quest or of a kind of place. It looks the same in the list and on the map. */
export function Chip({ number, kind }: Props) {
  return (
    <span className={looks({ number, kind })}>
      {kind && (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={iconOf(kind)} />
        </svg>
      )}
      {number}
    </span>
  );
}

/** The same as HTML, for Leaflet. */
export const chipHtml = ({ number, kind }: Props) =>
  `<span class="${looks({ number, kind })}">${kind ? `<svg viewBox="0 0 24 24"><path d="${iconOf(kind)}"/></svg>` : ""}${number ?? ""}</span>`;

import type { ReactNode } from "react";
import type { ChecklistEntry, EntryKind } from "../shared/checklist";
import type { ItemPicture, Mode, Named } from "../shared/types";
import { GameImage } from "./GameImage";

interface Props {
  mode: Mode;
  entry: ChecklistEntry;
  wikiLinks: Record<string, string>;
  /** What to know about it, such as "found in raid". Empty parts are left out. */
  about: (string | false | null | undefined)[];
  /** Set where the row has a picture. Null when there is none to show. */
  picture?: ItemPicture | null;
  selected?: boolean;
  /** The marker under the mouse belongs to this. */
  lit?: boolean;
  /** Set where clicking the name shows the entry on the map. */
  onSelect?: (() => void) | undefined;
  /** Leaves out the details once it is ticked. */
  brief?: boolean;
  onHover?(over: boolean): void;
}

/** Up to this many alternatives are all shown. Longer lists show the first and fold the rest. */
const MAX_SHOWN = 2;
export const PURPOSE: Record<EntryKind, string> = { key: "key", marker: "bring", plant: "bring", use: "bring", questItem: "quest item", handIn: "hand in" };

export const setHave = (mode: Mode, entry: ChecklistEntry, have: boolean) =>
  void window.tracker.setPacked(mode, [{ id: entry.id, count: entry.count }], have);

/** One thing to bring, find or hand in. */
export function Entry({ mode, entry, wikiLinks, about, picture, selected = false, lit = false, onSelect, brief, onHover }: Props) {
  const [first, ...others] = entry.items;
  const folded = entry.items.length > MAX_SHOWN;
  const wiki = (item: Named): ReactNode =>
    wikiLinks[item.id] && (
      <a className="wiki" href={wikiLinks[item.id]} target="_blank" rel="noreferrer" aria-label={`Wiki page for ${item.name}`}>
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
  const looks = ["entry", entry.have && "have", selected && "selected", lit && "lit", picture !== undefined && "pictured"];

  return (
    <li className={looks.filter(Boolean).join(" ")} onMouseEnter={() => onHover?.(true)} onMouseLeave={() => onHover?.(false)}>
      <input type="checkbox" aria-label={`I have ${entry.label}`} checked={entry.have} onChange={(event) => setHave(mode, entry, event.target.checked)} />
      {picture !== undefined && <GameImage className="item-picture" source={picture?.url ?? ""} />}
      {onSelect ? (
        <button className="link entry-name" aria-pressed={selected} onClick={onSelect}>
          {name}
        </button>
      ) : (
        <span className="entry-name">{name}</span>
      )}
      <div>{!folded && entry.items.map((item) => <div key={item.id}>{wiki(item)}</div>)}</div>
      {!(entry.have && brief) && (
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

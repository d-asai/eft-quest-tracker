import { useEffect, useRef, useState } from "react";
import type { ChecklistEntry } from "../shared/checklist";
import type { ItemPicture } from "../shared/types";
import { slotSpan } from "./format";

interface Props {
  entry: ChecklistEntry;
  /** Undefined while the item data is loading, or when tarkov.dev has no picture. */
  picture: ItemPicture | undefined;
  selected: boolean;
  onSelect(): void;
  onHave(have: boolean): void;
}

/** One checklist entry, drawn like an item in the stash. */
export function ItemSlot({ entry, picture, selected, onSelect, onHave }: Props) {
  const [failed, setFailed] = useState(false);
  const slot = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (selected) slot.current!.scrollIntoView({ block: "nearest" });
  }, [selected]);
  const { columns, rows } = slotSpan(picture);
  const others = entry.items.length - 1;
  return (
    <li ref={slot} className={entry.have ? "slot have" : "slot"} style={{ gridArea: `span ${rows} / span ${columns}` }}>
      <button aria-label={entry.label} title={entry.label} aria-pressed={selected} onClick={onSelect}>
        {picture && !failed ? <img src={picture.url} alt="" onError={() => setFailed(true)} /> : <span className="slot-name">{entry.items[0]?.name}</span>}
        <span className="slot-count">
          {others > 0 && <span>or {others}</span>}
          {entry.count > 1 && <span>×{entry.count.toLocaleString("en")}</span>}
        </span>
      </button>
      <input type="checkbox" aria-label={`I have ${entry.label}`} checked={entry.have} onChange={(event) => onHave(event.target.checked)} />
    </li>
  );
}

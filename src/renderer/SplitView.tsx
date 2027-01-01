import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useSaved } from "./saved";

/** Width of the left part, in percent. */
const STANDARD = 32;
const MIN = 22;
const MAX = 55;
const STEP = 2;
const clamp = (width: number) => Math.round(Math.min(MAX, Math.max(MIN, width)) * 10) / 10;

/** Two parts side by side. The line between them can be dragged, and moved with the arrow keys. */
export function SplitView({ children: [left, right] }: { children: [ReactNode, ReactNode] }) {
  const box = useRef<HTMLElement>(null);
  const [width, setWidth] = useSaved("list-width", (saved) => (typeof saved === "number" ? clamp(saved) : STANDARD));
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const { left: start, width: total } = box.current!.getBoundingClientRect();
    setWidth(clamp(((event.clientX - start) / total) * 100));
  };
  const press = (event: KeyboardEvent) => {
    if (event.key === "ArrowLeft") setWidth(clamp(width - STEP));
    if (event.key === "ArrowRight") setWidth(clamp(width + STEP));
  };
  return (
    <main ref={box} className="columns" style={{ "--list": `${width}%` } as CSSProperties}>
      {left}
      <div
        className="divider"
        role="separator"
        aria-label="Width of the quest list"
        aria-orientation="vertical"
        aria-valuemin={MIN}
        aria-valuemax={MAX}
        aria-valuenow={width}
        tabIndex={0}
        title="Drag to resize. Double-click to reset."
        onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
        onPointerMove={drag}
        onDoubleClick={() => setWidth(STANDARD)}
        onKeyDown={press}
      />
      {right}
    </main>
  );
}

const drawings = import.meta.glob<string>("./maps/*.svg", { query: "?raw", import: "default" });

/** Loads one map drawing. */
export async function loadDrawing(file: string): Promise<string> {
  const load = drawings[`./maps/${file}`];
  if (!load) throw new Error(`There is no drawing called ${file}`);
  return load();
}

/** A picture of a single floor, turned to the right by quarter turns. The caller must release it with URL.revokeObjectURL. */
export function floorImage(svg: string, group: string, quarters: number): string {
  // The page's security policy forbids inline styles, even in a document that is only being edited.
  // They are renamed while it is open, and work normally inside the finished picture.
  const parked = svg.replace(/(<\/?)style\b/g, "$1parked-style").replace(/\sstyle=/g, " parked-style=");
  const page = new DOMParser().parseFromString(parked, "image/svg+xml");
  for (const child of [...page.documentElement.children]) {
    const shown = child.id === group || child.getAttribute("data-keep-with-group") === group;
    if (child.nodeName === "g" && child.id && !shown) child.remove();
  }
  turnPage(page, quarters);
  const picture = new XMLSerializer().serializeToString(page).replaceAll("parked-style", "style");
  return URL.createObjectURL(new Blob([picture], { type: "image/svg+xml" }));
}

/** Puts the drawing inside a larger one that turns it. */
function turnPage(page: Document, quarters: number): void {
  if (quarters === 0) return;
  const drawing = page.documentElement;
  const [, , width = 0, height = 0] = drawing.getAttribute("viewBox")!.split(" ").map(Number);
  // Turning happens around the top left corner, so the drawing is then moved back into view.
  const shift = [[0, 0], [height, 0], [width, height], [0, width]][quarters]!;
  const frame = page.createElementNS("http://www.w3.org/2000/svg", "svg");
  frame.setAttribute("viewBox", quarters % 2 ? `0 0 ${height} ${width}` : `0 0 ${width} ${height}`);
  const turned = page.createElementNS("http://www.w3.org/2000/svg", "g");
  turned.setAttribute("transform", `translate(${shift.join(" ")}) rotate(${quarters * 90})`);
  page.replaceChild(frame, drawing);
  drawing.setAttribute("width", String(width));
  drawing.setAttribute("height", String(height));
  turned.append(drawing);
  frame.append(turned);
}

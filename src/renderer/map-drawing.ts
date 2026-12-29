const drawings = import.meta.glob<string>("./maps/*.svg", { query: "?raw", import: "default" });

/** Loads one map drawing. */
export async function loadDrawing(file: string): Promise<string> {
  const load = drawings[`./maps/${file}`];
  if (!load) throw new Error(`There is no drawing called ${file}`);
  return load();
}

/** A picture of a single floor. The caller must release it with URL.revokeObjectURL. */
export function floorImage(svg: string, group: string): string {
  // The page's security policy forbids inline styles, even in a document that is only being edited.
  // They are renamed while it is open, and work normally inside the finished picture.
  const parked = svg.replace(/(<\/?)style\b/g, "$1parked-style").replace(/\sstyle=/g, " parked-style=");
  const page = new DOMParser().parseFromString(parked, "image/svg+xml");
  for (const child of [...page.documentElement.children]) {
    const shown = child.id === group || child.getAttribute("data-keep-with-group") === group;
    if (child.nodeName === "g" && child.id && !shown) child.remove();
  }
  const picture = new XMLSerializer().serializeToString(page).replaceAll("parked-style", "style");
  return URL.createObjectURL(new Blob([picture], { type: "image/svg+xml" }));
}

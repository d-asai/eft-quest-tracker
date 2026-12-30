import { expect, test } from "vitest";
import { paintIcon } from "./app-icon";
import { DEFAULT_THEME, ICONS } from "./theme";

const colours = (svg: string) => new Set(svg.match(/#[0-9a-f]{6}/g));

test("every icon takes the colours of the theme", () => {
  const themes = [DEFAULT_THEME, { ...DEFAULT_THEME, accent: "#d9534f" }, { ...DEFAULT_THEME, background: "#0d1220" }];
  for (const [name, icon] of ICONS) {
    const [purple, red, navy] = themes.map((theme) => colours(paintIcon(icon, theme)));
    expect(
      [...red!].some((colour) => !purple!.has(colour)),
      name,
    ).toBe(true);
    expect(
      [...navy!].some((colour) => !purple!.has(colour)),
      name,
    ).toBe(true);
  }
});

import { expect, test } from "vitest";
import { ACCENTS, BACKGROUNDS, contrast, DEFAULT_THEME, parseColour, parseTheme, readableOn } from "./theme";

test("reads hex colours and refuses anything else", () => {
  expect(parseColour(" 9B80CB ")).toBe("#9b80cb");
  expect(parseColour("#9B80CB")).toBe("#9b80cb");
  for (const bad of ["", "#fff", "red", "#12345g", "#9b80cb; x"]) expect(parseColour(bad)).toBeNull();
});

test("a damaged saved theme falls back to the default, part by part", () => {
  expect(parseTheme(null)).toEqual(DEFAULT_THEME);
  expect(parseTheme("{")).toEqual(DEFAULT_THEME);
  expect(parseTheme('{"accent":"#5b8fd9","background":"#ffffff","rainbow":true,"icon":"skull"}')).toEqual({ ...DEFAULT_THEME, accent: "#5b8fd9", rainbow: true });
  expect(parseTheme('{"icon":"key"}')).toEqual({ ...DEFAULT_THEME, icon: "key" });
  expect(parseTheme('{"textSize":1.25,"rows":"compact"}')).toEqual({ ...DEFAULT_THEME, textSize: 1.25, rows: "compact" });
  expect(parseTheme('{"textSize":40,"rows":"none"}')).toEqual(DEFAULT_THEME);
});

test("accent text stays readable on every background, even for black", () => {
  expect(contrast("#000000", "#ffffff")).toBeCloseTo(21);
  for (const [, background] of BACKGROUNDS) {
    for (const accent of [...ACCENTS.map(([, colour]) => colour), "#000000", "#0000ff"]) {
      expect(contrast(readableOn(background, accent), background), `${accent} on ${background}`).toBeGreaterThanOrEqual(5.5);
    }
  }
  expect(readableOn("#0e0e10", "#9b80cb")).toBe("#9b80cb");
});

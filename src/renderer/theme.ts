export interface Theme {
  accent: string;
  background: string;
  rainbow: boolean;
  icon: string;
  /** How large text is, where 1 is standard. */
  textSize: number;
  rows: "compact" | "standard";
}

export const ACCENTS: [name: string, colour: string][] = [
  ["Purple", "#9b80cb"],
  ["Pink", "#c0718b"],
  ["Blue", "#5b8fd9"],
  ["Teal", "#4db6ac"],
  ["Green", "#8bc34a"],
  ["Orange", "#d9a04e"],
  ["Red", "#d9534f"],
  ["Grey", "#9e9ea0"],
];
/** All dark, so that text and map markers stay readable. */
export const BACKGROUNDS: [name: string, colour: string][] = [
  ["Black", "#0e0e10"],
  ["Graphite", "#1a1b1e"],
  ["Navy", "#0d1220"],
  ["Forest", "#0f1712"],
  ["Plum", "#180f1b"],
  ["Brown", "#19130d"],
];
export const ICONS: [name: string, icon: string][] = [
  ["Marker", "marker"],
  ["Terrain", "terrain"],
  ["Key", "key"],
  ["Bearing", "bearing"],
  ["Dog tag", "dogTag"],
  ["Bracket tick", "bracketTick"],
];
export const TEXT_SIZES: [name: string, size: number][] = [
  ["Small", 0.92],
  ["Standard", 1],
  ["Large", 1.12],
  ["Largest", 1.25],
];
export const DEFAULT_THEME: Theme = { accent: "#9b80cb", background: "#0e0e10", rainbow: false, icon: "marker", textSize: 1, rows: "standard" };

const STORAGE_KEY = "theme";

/** Accepts "#9B80CB" with or without the "#", and returns null for anything else. */
export function parseColour(text: string): string | null {
  const digits = /^#?([0-9a-f]{6})$/i.exec(text.trim())?.[1];
  return digits ? `#${digits.toLowerCase()}` : null;
}

/** Reads a saved theme, replacing anything missing or damaged with the default. */
export function parseTheme(saved: string | null): Theme {
  let theme: Partial<Theme> | null = null;
  try {
    theme = JSON.parse(saved ?? "null");
  } catch {
    // Falls back to the default below.
  }
  const background = BACKGROUNDS.find(([, colour]) => colour === theme?.background)?.[1];
  return {
    accent: parseColour(String(theme?.accent)) ?? DEFAULT_THEME.accent,
    background: background ?? DEFAULT_THEME.background,
    rainbow: theme?.rainbow === true,
    icon: ICONS.find(([, icon]) => icon === theme?.icon)?.[1] ?? DEFAULT_THEME.icon,
    textSize: TEXT_SIZES.find(([, size]) => size === theme?.textSize)?.[1] ?? DEFAULT_THEME.textSize,
    rows: theme?.rows === "compact" ? "compact" : "standard",
  };
}

export const loadTheme = () => parseTheme(localStorage.getItem(STORAGE_KEY));

export function applyTheme(theme: Theme): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(theme));
  const { style, dataset } = document.documentElement;
  style.setProperty("--accent", theme.accent);
  style.setProperty("--accent-text", readableOn(theme.background, theme.accent));
  style.setProperty("--ground", theme.background);
  style.setProperty("--px", `${theme.textSize}px`);
  dataset.rainbow = String(theme.rainbow);
  dataset.rows = theme.rows;
}

/** The accent, lightened just enough to be read as text on the background. */
export function readableOn(background: string, accent: string): string {
  let colour = accent;
  for (let white = 0; white <= 100 && contrast(colour, background) < MIN_CONTRAST; white += 5) colour = mix(accent, "#ffffff", white / 100);
  return colour;
}
/** Panels are a little lighter than the background, so this is above the usual 4.5. */
const MIN_CONTRAST = 5.5;

const channels = (colour: string) => [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));

/** The colour with a share, from 0 to 1, of the other one mixed in. */
export function mix(colour: string, other: string, share: number): string {
  const into = channels(other);
  return `#${channels(colour).map((value, at) => Math.round(value + (into[at]! - value) * share).toString(16).padStart(2, "0")).join("")}`;
}

/** Contrast ratio as defined by WCAG, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const luminance = (colour: string) => {
    const [r = 0, g = 0, blue = 0] = channels(colour).map((value) => {
      const part = value / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * blue;
  };
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

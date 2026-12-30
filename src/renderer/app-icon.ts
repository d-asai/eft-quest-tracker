import { ICON_SIZES } from "../shared/types";
import bearing from "./icons/bearing.svg?raw";
import bracketTick from "./icons/bracket-tick.svg?raw";
import dogTag from "./icons/dog-tag.svg?raw";
import key from "./icons/key.svg?raw";
import marker from "./icons/marker.svg?raw";
import terrain from "./icons/terrain.svg?raw";
import { mix, type Theme } from "./theme";

const DRAWINGS: Record<string, string> = { marker, terrain, key, bearing, dogTag, bracketTick };

/** The drawings use these colours for the default theme. The other colours, such as bone and steel, are the same in every theme. */
function repainted({ accent, background }: Theme): Record<string, string> {
  const darkest = mix(accent, "#000000", 0.55);
  return {
    "#b7a3dc": mix(accent, "#ffffff", 0.34),
    "#9078bd": accent,
    "#665389": mix(accent, "#000000", 0.3),
    "#41355a": darkest,
    "#2c2738": mix(darkest, background, 0.55),
    "#1f1d26": mix(darkest, background, 0.8),
    "#17171b": mix(background, "#ffffff", 0.05),
    "#0c0c0e": mix(background, "#000000", 0.3),
    "#34333b": mix(background, "#ffffff", 0.17),
    "#2b2a31": mix(background, "#ffffff", 0.13),
    "#45444c": mix(background, "#ffffff", 0.24),
  };
}

/** The icon's drawing in the colours of the theme. */
export function paintIcon(icon: string, theme: Theme): string {
  const colours = repainted(theme);
  return DRAWINGS[icon]!.replace(/#[0-9a-f]{6}/g, (colour) => colours[colour] ?? colour);
}

export const iconUrl = (icon: string, theme: Theme) => `data:image/svg+xml,${encodeURIComponent(paintIcon(icon, theme))}`;

/** Gives the window and the shortcuts the icon of the theme. */
export async function applyIcon(theme: Theme): Promise<void> {
  const image = new Image();
  image.src = iconUrl(theme.icon, theme);
  await image.decode();
  const pictures = ICON_SIZES.map(async (size) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    canvas.getContext("2d")!.drawImage(image, 0, 0, size, size);
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
    return new Uint8Array(await png!.arrayBuffer());
  });
  await window.tracker.setAppIcon(await Promise.all(pictures));
}

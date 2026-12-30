import { bossRef, EXTRACT_SIDES, extractRef, percent } from "../shared/markers";
import type { Boss, Extract, MapSpots, Named } from "../shared/types";
import { Chip } from "./Chip";
import { GameImage } from "./GameImage";

interface Props {
  map: Named;
  spots: MapSpots | null;
  /** Whether there is a map to point things out on. */
  drawn: boolean;
  selected: string | null;
  onSelect(ref: string): void;
}

const GROUPS: { title: string; sides: Extract["side"][] }[] = [
  { title: "Extracts", sides: ["pmc", "shared", ""] },
  { title: "Scav-only extracts", sides: ["scav"] },
];

/** Bosses and extracts, which are the same whatever quests are active. */
export function MapInfo({ map, spots, drawn, selected, onSelect }: Props) {
  if (!spots) return <p className="muted">Loading map data…</p>;
  const name = (ref: string, text: string, onMap: boolean) =>
    onMap && drawn ? (
      <button className="link entry-name" aria-pressed={selected === ref} onClick={() => onSelect(ref)}>
        {text}
      </button>
    ) : (
      <strong className="entry-name">{text}</strong>
    );
  const row = (ref: string) => (selected === ref ? "entry selected" : "entry");

  return (
    <div className="info">
      <p className="muted">Click a name to see it on the map.</p>
      <h3 className="group-head">
        Bosses <span className="count">{spots.bosses.length}</span>
      </h3>
      {spots.bosses.length === 0 && <p className="empty">tarkov.dev lists no bosses for {map.name}.</p>}
      <ul>
        {spots.bosses.map((boss) => {
          const ref = bossRef(boss.id);
          return (
            <li key={boss.id} className={row(ref)}>
              <GameImage className="face" source={boss.portrait} />
              {name(
                ref,
                boss.name,
                boss.places.some(({ position }) => position),
              )}
              <span className="count" title="Chance to be in a raid">
                {percent(boss.chance)}
              </span>
              <p className="about">{whereabouts(boss)}</p>
            </li>
          );
        })}
      </ul>
      {spots.goons && (
        <p className="empty muted">
          Players last reported the Goons (Knight's group) on {spots.goons.map},{" "}
          {new Date(spots.goons.time).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}.
        </p>
      )}
      {GROUPS.map(({ title, sides }) => {
        const extracts = spots.extracts.map((extract, index) => ({ ...extract, ref: extractRef(index) })).filter(({ side }) => sides.includes(side));
        if (extracts.length === 0) return null;
        return (
          <div key={title}>
            <h3 className="group-head">
              {title} <span className="count">{extracts.length}</span>
            </h3>
            <ul>
              {extracts.map(({ ref, name: extract, side, cost }) => (
                <li key={ref} className={row(ref)}>
                  <Chip kind={side === "scav" ? "scavExtract" : "extract"} />
                  {name(ref, extract, true)}
                  <span className="muted">{side !== "scav" && EXTRACT_SIDES[side]}</span>
                  {cost && <p className="about">Costs {cost}</p>}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {spots.extracts.length === 0 && <p className="empty">tarkov.dev lists no extracts for {map.name}.</p>}
    </div>
  );
}

function whereabouts({ places, after }: Boss): string {
  const where = places.length === 1 ? places[0]!.name : places.map(({ name, chance }) => `${name} ${percent(chance)}`).join(", ");
  return [where || "No fixed place", after && `from ${Math.round(after / 60)} min into the raid`].filter(Boolean).join(" · ");
}

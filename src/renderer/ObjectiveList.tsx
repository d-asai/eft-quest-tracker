import type { Mode, Objective } from "../shared/types";

interface Props {
  mode: Mode;
  questId: string;
  objectives: Objective[];
  /** Set where the map is already clear, so that it is not repeated for every objective. */
  mapName?: string;
}

export function ObjectiveList({ mode, questId, objectives, mapName }: Props) {
  return (
    <ul className="objectives">
      {objectives.map((objective) => (
        <li key={objective.id}>
          <label>
            <input
              type="checkbox"
              checked={objective.done}
              onChange={(event) => void window.tracker.setObjectiveDone(mode, questId, objective.id, event.target.checked)}
            />
            <span className="objective">
              <span>
                {withoutMap(objective.description, mapName) || "Objective without a description"}
                {objective.count > 1 && <strong> ×{objective.count.toLocaleString("en")}</strong>}
                {objective.optional && <em> Optional</em>}
              </span>
              {mapName === undefined && objective.maps.length > 0 && <span className="muted">{objective.maps.map((map) => map.name).join(", ")}</span>}
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}

function withoutMap(description: string, mapName: string | undefined): string {
  const ending = ` on ${mapName}`;
  return description.endsWith(ending) ? description.slice(0, -ending.length) : description;
}

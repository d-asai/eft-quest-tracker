import { useEffect, useState } from "react";
import type { Mode, TaskOption } from "../shared/types";

interface Props {
  mode: Mode;
  activeIds: string[];
  onAdded(id: string): void;
  onClose(): void;
}

const MAX_SHOWN = 50;

export function AddQuest({ mode, activeIds, onAdded, onClose }: Props) {
  const [tasks, setTasks] = useState<TaskOption[] | null>(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    const load = () => void window.tracker.listTasks(mode).then(setTasks);
    load();
    return window.tracker.onState(load); // The names may still be loading.
  }, [mode]);

  const text = search.trim().toLowerCase();
  const matches = (tasks ?? []).filter((task) => !activeIds.includes(task.id) && `${task.name} ${task.trader}`.toLowerCase().includes(text));

  const add = async (id: string) => {
    await window.tracker.setQuestStatus(mode, id, "active");
    onAdded(id);
  };

  return (
    <section className="panel details" aria-label="Add quest">
      <h2 className="panel-head">add a quest</h2>
      <div className="panel-body">
        <div className="filters">
          <input
            type="search"
            autoFocus
            placeholder="Quest or trader name"
            aria-label="Quest or trader name"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button onClick={onClose}>Close</button>
        </div>
        {tasks?.length === 0 && <p className="muted">Quest names are still loading.</p>}
        <ul className="options">
          {matches.slice(0, MAX_SHOWN).map((task) => (
            <li key={task.id}>
              <span>
                {task.name} <span className="muted">{[task.trader, task.faction].filter(Boolean).join(" · ")}</span>
              </span>
              <button aria-label={`Add ${task.name}`} onClick={() => void add(task.id)}>
                Add
              </button>
            </li>
          ))}
        </ul>
        {matches.length > MAX_SHOWN && (
          <p className="muted">
            Showing {MAX_SHOWN} of {matches.length}. Type a name to narrow it down.
          </p>
        )}
        {tasks && tasks.length > 0 && matches.length === 0 && <p className="muted">No other quests match.</p>}
      </div>
    </section>
  );
}

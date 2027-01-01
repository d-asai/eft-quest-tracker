import type { ReactNode } from "react";
import { MODE_NAMES } from "./format";
import { Icon, type IconName } from "./Icon";
import type { Mode } from "../shared/types";

interface Props {
  icon: IconName;
  title: string;
  /** What the person can do about it. */
  children: ReactNode;
}

export function EmptyState({ icon, title, children }: Props) {
  return (
    <div className="empty-state">
      <Icon name={icon} />
      <h1>{title}</h1>
      {children}
    </div>
  );
}

interface NoQuestsProps {
  mode: Mode;
  /** The mode the game was last in, when that is another one. */
  otherMode: Mode | null;
  onSwitch(mode: Mode): void;
  onAdd(): void;
}

export function NoQuests({ mode, otherMode, onSwitch, onAdd }: NoQuestsProps) {
  return (
    <EmptyState icon="quests" title={`No active ${MODE_NAMES[mode]} quests`}>
      <p className="muted">
        Quests appear here by themselves when you accept them in {MODE_NAMES[mode]}. Quests from before your oldest log file have to be added by hand.
      </p>
      <div className="actions">
        <button className="primary" onClick={onAdd}>
          Add quest
        </button>
        {otherMode && <button onClick={() => onSwitch(otherMode)}>Switch to {MODE_NAMES[otherMode]}</button>}
      </div>
    </EmptyState>
  );
}

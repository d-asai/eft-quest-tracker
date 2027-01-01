import { useState, type ReactNode } from "react";
import { Icon } from "./Icon";

interface Props {
  source: string;
  className: string;
  /** Shown in an empty frame of the same size when there is no picture. */
  fallback?: ReactNode;
}

/** A picture from tarkov.dev. */
export function GameImage({ source, className, fallback = <Icon name="unknown" /> }: Props) {
  const [failed, setFailed] = useState("");
  if (!source || failed === source) return <span className={`${className} no-picture`}>{fallback}</span>;
  return <img className={className} src={source} alt="" onError={() => setFailed(source)} />;
}

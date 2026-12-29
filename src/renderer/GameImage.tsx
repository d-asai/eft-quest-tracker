import { useState } from "react";

/** A picture from tarkov.dev. Leaves an empty frame of the same size when there is none. */
export function GameImage({ source, className }: { source: string; className: string }) {
  const [failed, setFailed] = useState("");
  if (!source || failed === source) return <span className={className} />;
  return <img className={className} src={source} alt="" onError={() => setFailed(source)} />;
}

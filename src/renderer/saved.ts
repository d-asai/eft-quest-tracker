import { useCallback, useState } from "react";

/** A choice that is kept on this PC. `read` gets what was saved, or null, and replaces anything it does not expect. */
export function useSaved<T>(key: string, read: (saved: unknown) => T): [value: T, save: (value: T) => void] {
  const [value, setValue] = useState(() => read(load(key)));
  const save = useCallback(
    (next: T) => {
      localStorage.setItem(key, JSON.stringify(next));
      setValue(next);
    },
    [key],
  );
  return [value, save];
}

function load(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

export const asStrings = (saved: unknown): string[] => (Array.isArray(saved) ? saved.map(String) : []);

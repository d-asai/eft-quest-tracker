/** True when the text has every word of the search in it, in any order: "dorm 114" finds "Dorm room 114 key". */
export function matches(search: string, text: string): boolean {
  const lower = text.toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => lower.includes(word));
}

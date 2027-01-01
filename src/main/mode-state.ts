import type { QuestChange } from "../../quest-watcher.mjs";
import { isTicked, resolveQuest } from "../shared/corrections";
import type { ModeState, Named, Position, Quest, Zone } from "../shared/types";
import type { ModeData } from "./store";

/** Combines the logged quests of one mode with the saved corrections. */
export function buildModeState(
  logged: QuestChange[],
  saved: ModeData,
  findDetails: (questId: string) => any,
  findTrader: (traderId: string) => any = () => undefined,
): Omit<ModeState, "hasTasks"> {
  const log = new Map(logged.map((change) => [change.taskId, change]));
  const active: Quest[] = [];
  const corrected: Quest[] = [];

  for (const id of new Set([...log.keys(), ...Object.keys(saved.quests)])) {
    const resolved = resolveQuest(log.get(id), saved.quests[id], saved.wipeDate);
    if (!resolved) continue;
    const list = resolved.status === "active" ? active : resolved.manual ? corrected : null;
    if (!list) continue;

    const details = findDetails(id);
    // The log names the trader, also for quests that tarkov.dev does not list.
    const trader = details?.trader ?? findTrader(log.get(id)?.traderId ?? "");
    const ticks = saved.objectives[id] ?? {};
    list.push({
      id,
      name: details?.name ?? null,
      trader: trader?.name ?? "",
      traderImage: trader?.imageLink ?? "",
      image: details?.taskImageLink ?? "",
      wikiLink: details?.wikiLink ?? "",
      maps: uniqueById((details?.objectives ?? []).flatMap((o: any) => o.maps)),
      requirements: details ? requirements(details, findDetails) : [],
      objectives: (details?.objectives ?? []).map((o: any) => ({
        id: o.id,
        type: o.type,
        description: o.description,
        optional: Boolean(o.optional),
        count: o.count ?? 1,
        maps: o.maps,
        // "Sell any item" objectives list thousands of items, which nobody needs to see.
        items: o.type === "sellItem" ? [] : (o.items ?? []),
        requiredKeys: o.requiredKeys ?? [],
        markerItem: o.markerItem ?? null,
        questItem: o.questItem ?? null,
        foundInRaid: Boolean(o.foundInRaid),
        zones: zones(o.zones ?? []),
        locations: (o.possibleLocations ?? []).flatMap((place: any) => place.positions.map((position: Position) => ({ mapId: place.map, position }))),
        done: isTicked(ticks[o.id], log.get(id), saved.wipeDate),
      })),
      status: resolved.status,
      manual: resolved.manual,
      since: resolved.time,
    });
  }
  const newestFirst = (a: Quest, b: Quest) => b.since.localeCompare(a.since);
  return {
    active: active.sort(newestFirst),
    corrected: corrected.sort(newestFirst),
    packed: saved.packed,
    wipeDate: saved.wipeDate,
  };
}

const STATUS_WORDS: Record<string, string> = { complete: "completed", active: "accepted", failed: "failed" };
const COMPARED: Record<string, string> = { ">=": " or more", "<=": " or less" };

/** Player level, trader standing and earlier quests. Conditions that tarkov.dev only knows by number are left out. */
function requirements(details: any, findDetails: (questId: string) => any): string[] {
  const level = details.minPlayerLevel > 1 ? [`Player level ${details.minPlayerLevel}`] : [];
  const traders = (details.traderRequirements ?? []).map(({ trader, requirementType, compareMethod, value }: any) =>
    requirementType === "level" ? `${trader.name} loyalty level ${value}` : `${trader.name} reputation ${value}${COMPARED[compareMethod] ?? ""}`,
  );
  const quests = (details.taskRequirements ?? []).flatMap(({ task, status }: any) => {
    const name = findDetails(task)?.name;
    return name ? [`${name} ${status.map((word: string) => STATUS_WORDS[word] ?? word).join(" or ")}`] : [];
  });
  return [...level, ...traders, ...quests];
}

/** tarkov.dev lists some zones twice. */
function zones(list: any[]): Zone[] {
  const unique = new Map(list.map((zone) => [`${zone.map} ${JSON.stringify(zone.position)}`, zone]));
  return [...unique.values()].map((zone) => ({ mapId: zone.map, position: zone.position, outline: zone.outline ?? [] }));
}

function uniqueById(list: Named[]): Named[] {
  return [...new Map(list.map((entry) => [entry.id, entry])).values()];
}

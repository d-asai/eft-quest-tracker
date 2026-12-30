# EFT Quest Tracker

A Windows app that shows your active Escape from Tarkov quests while you play, what to bring, and where to go on an interactive map.

It only reads the game's log files. It does not read game memory, change game files, look at network traffic or send input to the game. It is not affiliated with Battlestate Games.

## Install

Download the newest `EFT-Quest-Tracker-Setup` from [Releases](https://github.com/d-asai/eft-quest-tracker/releases/latest) and run it. The installer is not code-signed, so Windows SmartScreen may warn about an unknown publisher. The app keeps itself up to date.

## What it does

- Shows active quests for PvP, PvE and seasonal, live from the game logs. The logs do not record objective progress, so you tick objectives off yourself.
- Numbers your quests on the map of each location, with their objectives, locked doors, and loose key and item spawns. Maps can be turned.
- Lists the keys and items to bring to each location.
- Shows the wiki guide of each quest, and finds the quests that use an item or key.

## Build it yourself

Needs Node 24.

```
npm ci
npm start
```

`npm test` runs the tests, `npm run typecheck` checks the types, and `npm run dist` builds the installer into `release/`.

## Credits

- Quest, item and map data, satellite maps and game pictures: [tarkov.dev](https://tarkov.dev). The game's pictures belong to Battlestate Games.
- Map drawings: Shebuka and the [tarkov-dev-svg-maps](https://github.com/the-hideout/tarkov-dev-svg-maps) authors, [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), non-commercial use only
- Quest guides: [Escape from Tarkov Wiki](https://escapefromtarkov.fandom.com/wiki/), [CC BY-NC-SA](https://www.fandom.com/licensing), non-commercial use only
- Map settings: [tarkov-dev](https://github.com/the-hideout/tarkov-dev), MIT
- Lettering: [Chakra Petch](https://github.com/m4rc1e/Chakra-Petch), SIL Open Font License 1.1

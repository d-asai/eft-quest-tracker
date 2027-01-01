<img src="build/icon.png" alt="" width="72" align="right">

# EFT Quest Tracker

A Windows app that shows your active Escape from Tarkov quests while you play, what to bring, and where to go on an interactive map.

![Quests numbered on the map of Customs, in the same colours as in the list](docs/images/customs.png)

It only reads the game's log files. It does not read game memory, change game files, look at network traffic or send input to the game. It is not affiliated with Battlestate Games.

## Install

Download the newest `EFT-Quest-Tracker-Setup` from [Releases](https://github.com/d-asai/eft-quest-tracker/releases/latest) and run it. The installer is not code-signed, so Windows SmartScreen may warn about an unknown publisher. The app tells you when there is a new version, and only updates when you choose to.

## What it does

**Follows your quests by itself.** It reads the game logs and keeps PvP, PvE and seasonal quests apart. The logs do not record objective progress, so you tick objectives off yourself.

**Shows where to go.** Every quest has its own number and colour on the map. Click one to bring its places forward and dim the rest. Point at a pin to see which objective it belongs to, or at an objective to see its pin.

![One quest picked, with its objectives in the list and on the map](docs/images/one-quest.png)

**Covers 13 maps.** Turn them the way you like, switch floors, and swap between the drawing and the satellite picture where there are both.

![Streets of Tarkov, turned a quarter to the right](docs/images/rotated.png)

**Tells you what to bring.** Keys, items to plant and quest items for each map, with where they can spawn.

![The items to bring to Customs, laid out like the stash](docs/images/items.png)

**Has the guide at hand.** Each quest shows what it needs, its objectives, and its guide from the wiki, such as the parts for a Gunsmith build.

![A Gunsmith quest with its specifications and an example build](docs/images/quest.png)

**Answers "do I need this?"** Search for an item or key to see which quests use it.

![Searching for a Salewa and finding the quests that need it](docs/images/search.png)

The pictures show an example profile.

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

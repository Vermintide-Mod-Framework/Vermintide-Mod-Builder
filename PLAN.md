# Plan

The levels package, the `.package` parser and the mod's `packages` list are done. Their decisions are in AGENTS.md.

## Sound banks in the levels package

A level plays sounds by event name, so sync can't find the banks a level needs. Today they're listed in the mod's own
package, which loads at game start and can't leave anything out. The mini missions list 21 game banks there: 508 MB
loaded from game start, and 8 of the banks are copies of ones the game always has loaded.

- A mod with levels gets its banks in `levels.package`, so they load with the levels.
- The mod's own banks: sync lists every bank in `config.json`'s `soundbanks` in `levels.package`. `vmb add soundbank`
  stops listing the bank in the mod's own package for a mod with levels. A mod without levels keeps them there.
- Game banks: `config.json` gets `"game_soundbanks": []`, the game banks the mod's levels need, like
  `"wwise/level_magnus_tower"`. Missing means none. Sync lists them in `levels.package`.
- Sync also follows both lists for `sources.txt`, as it does for what a package lists today.
- With externalizing on, sync leaves out the banks the game has loaded and the ones the mod's own package lists, like
  anything else.
- A bank the mod's own package lists stays out of `levels.package`, as levels and tomes do. That's how a mod with levels
  keeps a bank loaded from game start, for sounds outside its levels.
- Test runs: the Content's level packages get the game banks too, next to the mod's own banks.
- Docs: Command-Add, Command-Sync, Configuration. AGENTS.md: the sound bank decisions.
- The level mods by hand:
  - The Red Moon Inn: its music's `wwise_dep` leaves its own package.
  - The mini missions: the 21 `wwise_dep` entries leave their own package for `game_soundbanks`.

## Status

- [ ] Sync lists `soundbanks` and `game_soundbanks` in `levels.package`, and follows them for `sources.txt`.
- [ ] `vmb add soundbank` and `vmb remove soundbank` for a mod with levels.
- [ ] Test runs get the game banks.
- [ ] Tests and docs.
- [ ] The Red Moon Inn and the mini missions moved over.

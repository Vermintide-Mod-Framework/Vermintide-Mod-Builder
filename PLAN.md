# The levels package

A mod's levels go in their own package, which loads with the levels instead of at game start. Resolve leaves out the
game resources the game has loaded by then. The Red Moon Inn goes from 427 MB to 141 MB.

## How it works

- `vmb add level` and `vmb sync` list the levels and tomes in `resource_packages/<mod>/levels.package`.
- `levels.lua` gives each level that package. Custom Missions Support loads it after the game's packages for the level.
- With `"leave_out_game_resources": true` in the mod's `config.json`, `vmb resolve` follows the references from the
  levels, as it does for `sources.txt`. It writes the resources they use into `levels.package` with
  `IGNORE_DEPENDENCIES = true`, minus what the game has loaded: its always-loaded packages and the packages every level
  lists. It doesn't compile. Without the setting, `levels.package` only lists the levels and tomes, and they bring
  everything they use.
- `vmb build` compiles the mod as it is.
- `vmb watch` skips resolve's writes to `levels.package`.
- `vmb info` lists the game packages that would leave out the most.

## Why

- The engine only loads a package once everything it uses is loaded, so it can't load at game start.
- The list is as complete as `sources.txt`.
- One package for all levels, so shared resources aren't bundled twice.
- A game update can break it until resolve and build run again.

## Status

- [x] Custom Missions Support loads and unloads a level's `package`.
- [x] Reading the game's bundles (`src/lib/bundles.js`).
- [ ] `add` and `sync` write `levels.package`.
- [ ] `resolve` writes the trimmed list when `leave_out_game_resources` is on, and only the levels and tomes when it's
      off.
- [ ] `build` without `--optimize`.
- [ ] `watch` skips resolve's writes.
- [ ] `info` suggestions.
- [ ] Tests and docs.
- [ ] Move the four level mods' levels into `levels.package` by hand.

## Open

- Whether `leave_out_game_resources` is on or off when `config.json` doesn't have it.

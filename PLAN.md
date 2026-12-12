# The levels package

A mod's levels go in their own package, which loads with the levels instead of at game start. Resolve can leave out the
game resources the game has loaded by then. The Red Moon Inn goes from 427 MB to 141 MB.

## How it works

- `resource_packages/<mod>/levels.package` is vmb's, like `levels.lua`. Only `vmb resolve` writes it, whole, with a
  "generated, don't edit" header. `vmb add level` already runs resolve. `vmb sync` doesn't touch it.
- It lists every `.level` under `levels/<mod>/` and its tome, if there is one. The mod's own package no longer lists
  levels or tomes. It keeps the levels' Lua files and pictures, which the game needs before the levels load.
- `levels.lua` gives each level the levels package. Custom Missions Support loads it after the game's packages for the
  level.
- `vmb resolve` reads `"externalize_dependencies"` from the mod's `config.json`, `false` by default. `--externalize`
  and `--no-externalize` override it for one run.
- With it on, resolve follows the references from the levels and tomes, as it does for `sources.txt`, and looks up
  `core` references in the Modding Tools' `core`. It adds `IGNORE_DEPENDENCIES = true` and what they use to
  `levels.package`, minus what is loaded by then: the game's always-loaded packages, the game packages every level
  lists, and the mod's own package.
- With it off, `levels.package` only lists the levels and tomes, which bring everything they use.
- `vmb build` compiles the mod as it is. A mod with levels but no `levels.package` stops the build with a message to
  run `vmb resolve`.
- `vmb watch` passes `--externalize` and `--no-externalize` to resolve, and skips vmb's writes to `levels.package`.
- `vmb info` lists the game packages that would leave out the most.

## Why

- The engine only loads a package once everything it uses is loaded, so it can't load at game start.
- The list is as complete as `sources.txt`. On the Red Moon Inn, every resource the compiler bundled is a file resolve
  found, apart from 14 from `core`.
- One package for all levels, so shared resources aren't bundled twice.
- Every `.level` under the levels folder goes in, so levels a mod spawns from Lua, like the Red Moon Inn's hero rooms,
  need no setting.
- Off by default: a game update can break an externalized mod until resolve and build run again.

## Status

- [x] Custom Missions Support loads and unloads a level's `package`.
- [x] Reading the game's bundles (`src/lib/bundles.js`).
- [ ] `resolve` writes `levels.package`. `sync` stops listing tomes in the mod's package.
- [ ] `add` stops listing the level and tome in the mod's package.
- [ ] `resolve` reads `externalize_dependencies` and the flags.
- [ ] `build` without `--optimize`.
- [ ] `watch` passes the flags and skips vmb's writes.
- [ ] `info` suggestions.
- [ ] Tests and docs.
- [ ] The four level mods: take the levels and tomes out of their packages by hand.

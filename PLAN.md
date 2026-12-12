# The levels package

A mod's levels go in their own package, which loads with the levels instead of at game start. Resolve can leave out the
game resources the game has loaded by then. The Red Moon Inn goes from 427 MB to 141 MB.

## How it works

- `vmb add level` and `vmb sync` list the levels and tomes in `resource_packages/<mod>/levels.package`.
- `levels.lua` gives each level that package. Custom Missions Support loads it after the game's packages for the level.
- `vmb resolve` writes `sources.txt` and `levels.package`.
- It reads `"externalize_dependencies"` from the mod's `config.json`, `false` by default. `--externalize` and
  `--no-externalize` override it for one run.
- With it on, resolve follows the references from everything `levels.package` lists, as it does for `sources.txt`, and
  looks up `core` references in the Modding Tools' `core`. It writes what they use into `levels.package` with
  `IGNORE_DEPENDENCIES = true`, minus what is loaded by then: the game's always-loaded packages, the game packages every
  level lists, and the mod's own package.
- With it off, resolve takes that list back out of `levels.package`, so it lists only what was put there by hand, by
  `add` and by `sync`. Those bring everything they use.
- `vmb build` compiles the mod as it is.
- `vmb watch` passes `--externalize` and `--no-externalize` to resolve, and skips resolve's writes to `levels.package`.
- `vmb info` lists the game packages that would leave out the most.

## Why

- The engine only loads a package once everything it uses is loaded, so it can't load at game start.
- The list is as complete as `sources.txt`. On the Red Moon Inn, every resource the compiler bundled is a file resolve
  found, apart from 14 from `core`.
- One package for all levels, so shared resources aren't bundled twice.
- Off by default: a game update can break an externalized mod until resolve and build run again.

## Status

- [x] Custom Missions Support loads and unloads a level's `package`.
- [x] Reading the game's bundles (`src/lib/bundles.js`).
- [ ] `add` and `sync` write `levels.package`.
- [ ] `resolve` writes or removes the externalized list.
- [ ] `build` without `--optimize`.
- [ ] `watch` passes the flags and skips resolve's writes.
- [ ] `info` suggestions.
- [ ] Tests and docs.
- [ ] Move the four level mods' levels into `levels.package` by hand.

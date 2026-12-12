# Plan

The levels package and the `.package` parser are done. Their decisions are in AGENTS.md.

## The mod's packages in config.json

The levels package is one package for the whole mod, so the game packages it can leave out are set once for the mod.
Today each level in `config.json` has its own `packages`, and sync only leaves out what every level lists.

- `config.json` gets one top-level `"packages": []`: game packages that load with the mod's levels package. Missing
  means none. Each level's `packages` in `config.json` goes away.
- Loading stays as it is. Sync adds the list to every level's `packages` in `levels.lua` and on every level's line in
  `vmb_levels.lua`, where it puts each level's own list today.
- Sync leaves out what's in the always-loaded packages, this list and the mod's own package.
- The packages in `level_settings.lua` and `levels:add` have nothing to do with it.
- `vmb info` tells the modder to add a package to `packages` in `config.json`.
- Docs: Command-Sync, Configuration, the `level_settings.lua` template's comment. AGENTS.md: the line on `config.json`'s
  packages per level.
- The Red Moon Inn: its two packages move to the top-level list.

## Status

- [x] One mod-level `packages` in `config.json` replaces each level's.
- [x] `vmb info`, tests and docs.
- [x] The Red Moon Inn's `config.json`.

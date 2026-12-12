# Plan

The levels package is done. Its decisions are in AGENTS.md.

## A level's packages go in config.json

Sync needs the game packages each level loads, to leave out what they have. Today it reads them from `packages` in
`level.lua` or `level_settings.lua` with a regex. Those files are the modder's, and a list built in code is read wrong.

- Each level's entry in `config.json` gets `"packages": []`, the game packages to load with the level. Missing means
  none.
- Sync writes the list into `levels.lua`. Each level gets `packages` next to `package`. Custom Missions puts a level's
  own fields over its `level_settings`, so the game uses this list.
- Sync writes the list into `vmb_levels.lua` in the Content, on each level's line. `vmb_level_settings.lua` adds it to
  the level's Content package for test runs. It stops reading `packages` from `level_settings.lua`.
- Sync reads the list from `config.json` for externalizing. It no longer reads the level's Lua.
- The `level_settings.lua` template drops `packages`. A `packages` left in `level_settings.lua` is ignored.
- `vmb info` tells the modder to add a package to every level's `packages` in `config.json`.
- Docs: Command-Add, Command-Sync, Configuration. AGENTS.md: the decision that `packages` goes in
  `level_settings.lua`.
- The level mods: move their `packages` from `level_settings.lua` to `config.json` by hand. Only the Red Moon Inn has
  any.

## Reading .package files

`.package` files are the engine's simplified JSON. vmb reads their lists with regexes that miss `/* */` comments and
commas.

- `src/lib/sjson.js` reads the format: `key = value` at the top level, `//` and `/* */` comments, strings, numbers,
  `true`, `false`, `null`, lists with or without commas, objects, and keys with or without quotes.
- Every read of a `.package` uses it: the mod's own package and `levels.package` in `levels_package.js`, and the check
  for an entry that's already there in `package_file.js`.
- Edits stay line-based in `package_file.js`, so the modder's formatting is kept.

## Status

- [ ] `packages` in `config.json`: sync writes it to `levels.lua` and `vmb_levels.lua`, and externalizing reads it.
- [ ] Templates, `vmb info`, tests and docs.
- [ ] The Red Moon Inn's `packages` moved to `config.json`.
- [ ] `src/lib/sjson.js` with tests.
- [ ] `levels_package.js` and `package_file.js` read with it.

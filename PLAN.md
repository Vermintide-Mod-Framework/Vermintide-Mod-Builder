# Plan

The levels package is done. Its decisions are in AGENTS.md.

## A level's packages in config.json

Sync needs the game packages each level loads, to leave out what they have. Today it reads them from `packages` in
`level.lua` or `level_settings.lua` with a regex. Those files are the modder's, and a list built in code is read wrong.

- Each level's entry in `config.json` can have `"packages": []`. They load with the level, on top of the packages in
  `level_settings.lua` and `levels:add`. Missing means none.
- A level loads every package from all three lists. Custom Missions joins the packages of a level's `level_settings`
  and its definition (done). A package listed twice is loaded once.
- Sync adds the list to each level's `packages` in `levels.lua`, next to `package`.
- Sync writes the list on each level's line in `vmb_levels.lua` in the Content. `vmb_level_settings.lua` adds it to the
  level's Content package for test runs, as it does with `level_settings.lua`'s packages.
- Externalizing only counts the packages in `config.json`. Sync no longer reads the level's Lua. A package only the Lua
  lists still loads, but its resources stay in `levels.package`.
- `level_settings.lua` and `levels:add` keep their `packages` as they are.
- `vmb info` tells the modder to add a package to every level's `packages` in `config.json`.
- Docs: Command-Add, Command-Sync, Configuration. AGENTS.md says a `packages` in `level.lua` replaces
  `level_settings.lua`'s. That's no longer true.
- The Red Moon Inn: add `inn_dependencies` and `inn` to its `config.json`.

## Reading .package files

`.package` files are the engine's simplified JSON. vmb reads their lists with regexes that miss `/* */` comments and
commas.

- `src/lib/sjson.js` reads the format: `key = value` at the top level, `//` and `/* */` comments, strings, numbers,
  `true`, `false`, `null`, lists with or without commas, objects, and keys with or without quotes.
- Every read of a `.package` uses it: the mod's own package and `levels.package` in `levels_package.js`, and the check
  for an entry that's already there in `package_file.js`.
- Edits stay line-based in `package_file.js`, so the modder's formatting is kept.

## Status

- [x] Custom Missions joins the packages of `level_settings` and the definition.
- [x] `packages` in `config.json`: sync writes it to `levels.lua` and `vmb_levels.lua`, and externalizing reads it.
- [x] Templates, `vmb info`, tests and docs.
- [x] The Red Moon Inn's `packages` added to its `config.json`.
- [x] `src/lib/sjson.js` with tests.
- [x] `levels_package.js` and `package_file.js` read with it.

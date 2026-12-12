# Plan

The levels package is done. Its decisions are in AGENTS.md.

## Reading a level's packages

Sync needs the game packages each level loads, to leave out what they have. Today it reads them from `packages` in
`level.lua` or `level_settings.lua` with a regex. Those files are the modder's, and a list built in code is read wrong.

- `packages` stays in `level_settings.lua`, the game's place for it.
- Sync runs each level's `level_settings.lua` in a Lua interpreter, with nothing else loaded, and takes `packages` from
  the table it returns. The file is plain data by design: Toolcenter loads it before the game defines its levels.
- If the file fails to run, sync stops and names the file.
- Sync stops reading `level.lua`. It can call mod code, so it can't run on its own. The docs say to set `packages` in
  `level_settings.lua` only, since a `packages` in `level.lua` replaces it in the game.
- The interpreter is a dependency that pkg can pack, like fengari, which is plain JavaScript.

## Reading .package files

`.package` files are the engine's simplified JSON. vmb reads their lists with regexes that miss `/* */` comments and
commas.

- `src/lib/sjson.js` reads the format: `key = value` at the top level, `//` and `/* */` comments, strings, numbers,
  `true`, `false`, `null`, lists with or without commas, objects, and keys with or without quotes.
- Every read of a `.package` uses it: the mod's own package and `levels.package` in `levels_package.js`, and the check
  for an entry that's already there in `package_file.js`.
- Edits stay line-based in `package_file.js`, so the modder's formatting is kept.

## Status

- [ ] Sync reads `packages` by running `level_settings.lua`, and no longer reads `level.lua`.
- [ ] Tests and docs.
- [ ] `src/lib/sjson.js` with tests.
- [ ] `levels_package.js` and `package_file.js` read with it.

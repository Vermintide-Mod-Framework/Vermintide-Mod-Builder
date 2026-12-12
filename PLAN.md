# Plan

The levels package, the `.package` parser, the mod's `packages` list, the sound bank lookup, `vmb link`, the rename to
`vmb generate` and the faster generate are done. Their decisions are in AGENTS.md.

## Bundling dependencies is the modder's choice

Generate writes `sources.txt` for any mod whose files name game paths, or that has levels. That's a guess. The Unreal
Tournament mod's Lua names game effects and units it uses from the game's own packages, so it got a `sources.txt` of 88
game files it doesn't need. A weapon mod without levels, whose units use game materials, does need one.

- The `generate` section of `config.json` gets `"bundle_dependencies"`, `false` by default.
- On: generate writes `sources.txt` with the game files the mod uses, and build compiles them into the mod.
- Off: generate doesn't write or change `sources.txt`. A `sources.txt` that's there is still staged by build.
- `vmb add level` turns it on. A new level uses the game's skydome and environment, so it doesn't build without them.
- `externalize_dependencies` needs it. Generate stops with a message when externalizing is on and bundling is off.
- The current guess goes: a mod with levels, or one that names game files, no longer gets a `sources.txt` by itself.
- Docs: Command-Generate, Configuration, Command-Add. AGENTS.md: the lines on `sources.txt`.
- The mods by hand: the four level mods get `"bundle_dependencies": true`. Unreal Tournament's new `sources.txt`, made
  by the guess, is deleted.

## The dependencies section

`config.json`'s `generate` section is `dependencies`, with one name per setting:

- `bundle` (was `bundle_dependencies`) and `externalize` (was `externalize_dependencies`).
- `include` (unchanged): extra entries for `sources.txt`.
- `include_with_levels` (was `levels_package`): extra entries for the levels package.
- `exclude` (was `ignore`): entries to keep out of `sources.txt`, with what they'd pull in.
- `packages` (unchanged): game packages that load with the levels package.

## Status

- [x] `bundle_dependencies` in `config.json`, read by generate, set by `vmb add level`.
- [x] The check with `externalize_dependencies`.
- [x] Tests and docs.
- [x] The mods: the four level mods turned on, Unreal Tournament's `sources.txt` deleted.
- [x] The dependencies section, in vmb and the mods.

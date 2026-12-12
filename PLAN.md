# The levels package

A mod's levels go into a package of their own. The package loads when one of the levels loads, not when the game
starts. Resolve then leaves out of it the game resources that the game already has loaded at that point. This makes
level mods much smaller. The Red Moon Inn goes from 427 MB to 141 MB.

## How it works

- A mod with levels has `resource_packages/<mod>/levels.package` in its folder. `vmb add level` and `vmb sync` list the
  levels and their tomes there. The levels' Lua files and pictures stay in the mod's own package, because the game
  needs them before the levels load.
- `levels.lua` gives every level the levels package's name in its `package` field. Custom Missions Support loads the
  package when one of the levels loads, after the game's packages for that level. It unloads it before them.
- `vmb resolve` writes the levels package's full contents into the mod, from the same scan that writes `sources.txt`.
  It doesn't compile anything. It follows the references from the levels and tomes, as it already does for
  `sources.txt`, and keeps the files that are resources the game loads: units, materials, textures, particles, flow,
  animations and so on. Files the compiler only reads, like `.bsi` and `.dds`, are skipped. Resolve takes out what the
  game has loaded when the levels load. That is the game's always-loaded packages, and the game packages that every
  level lists in `packages` in its settings. It writes the rest into `levels.package` with `IGNORE_DEPENDENCIES = true`,
  with the levels and tomes. It writes the file only when it changed.
- `vmb build` compiles the mod's files as they are, once. It never changes them, not even in the staging folder.
- `vmb watch` runs resolve before build, so the list stays up to date when a level changes. It skips resolve's own
  writes to `levels.package`.
- `vmb info` shows which game packages have the most of what the levels package still lists. Adding one to every
  level's `packages` lets resolve leave it out.

## Why this way

- Resolve already finds everything the mod's files use, so it writes this list too, in the same pass. Resolve and
  build don't overlap: resolve decides what goes in, build compiles it once. The list goes in the mod's source, so the
  modder can see what ships.
- The list is as complete as `sources.txt`. If resolve misses a file, the build already lacks it today, with or
  without the levels package.
- What the game has loaded comes from the game's real bundles. A resource left out by mistake crashes the game when
  the package loads. One kept by mistake only costs space.
- The engine only brings a package online once everything it uses is loaded. So the levels package has to load after
  the game's packages, not with the mod at startup.
- One package for all the levels keeps resources the levels share from being bundled once per level.
- A game update can move a resource out of a game package. The levels then fail to load until resolve and build run
  again.

## Status

- [x] Custom Missions Support loads a level's `package` after the game's packages, and unloads it before them.
- [x] vmb reads the game's bundles and hashes names (`src/lib/bundles.js`).
- [ ] `vmb add level` and `vmb sync` write `levels.package`, and `levels.lua` gives the levels its name.
- [ ] `vmb resolve` writes the trimmed list into `levels.package`.
- [ ] `vmb build` goes back to compiling the mod as it is: no `--optimize`, no second pass.
- [ ] `vmb watch` skips resolve's writes to `levels.package`.
- [ ] `vmb info` suggests game packages from resolve's last result.
- [ ] Tests and docs.
- [ ] The Red Moon Inn, Mini-Missions, Test Level and Custom Levels Testing move their levels into `levels.package` by
      hand. vmb has no migration code between alphas.

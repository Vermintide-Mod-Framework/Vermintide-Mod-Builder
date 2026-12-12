# Working on vmb

vmb is a Windows CLI for making, building and uploading Vermintide 2 mods. It also sets up mods' levels in the Modding
Tools Content, so the level editor can work on them.

## Setup and checks

It needs Node.js 26 and pnpm.

    pnpm install
    pnpm format
    pnpm lint
    pnpm test

Run all three checks before every commit. The workflows run them too. `pnpm exe` builds `vmb.exe`, and `pnpm build`
builds it with the release zip.

The tests don't need the game, the Modding Tools or Steam. They work on temporary folders with a stand-in Content. Add
tests for new behaviour in `tests/`.

## Layout

- `vmb.js` starts `src/vmb.js`, which reads the command line and runs a task.
- `src/tasks/` has one file per command.
- `src/tools/` has the work the commands share: building, resolving sources, levels, the Content setup.
- `src/modules/` holds the settings: `cl` for the command line, `config` for `.vmbrc`, `cfg` for a mod's `itemV2.cfg`.
- `src/flags.js` declares every flag each command takes. A flag that isn't there is an error.
- `embedded/templates/` has the EJS templates for the files vmb writes. pkg packs `embedded` into the exe.
- `docs/` has the wiki pages. `vmb help <command>` prints them, and `.github/workflows/wiki.yml` publishes them.

## Code

- ES modules, with `.js` in relative imports and `node:` before Node's own modules.
- Prettier formats the code. Don't format by hand against it.
- The settings modules are set up once by `vmb()`. Code reads folders and settings from them. Don't pass folders
  through function arguments. Functions about a mod take the mod's name.
- Don't add migration code between alpha versions.
- In the Content, vmb keeps its setup in files of its own. It only adds two hooks to Steam's files: an entry in
  `scripts/settings/dlc_settings.lua` and one in `resource_packages/boot_assets.package`.
- `vmb remove` goes by `config.json`. `add` and `sync` don't clean anything up.
- Output goes through `src/print.js`: `print.log`, `print.warn` and `print.error`, never `console` directly.
- A task returns its exit code. vmb never calls `process.exit`: Node exits once nothing is left running, so a command
  must not leave a process, timer or watcher open. `vmb watch` keeps running through its watchers.

## A new command or flag

Add the flags to `src/flags.js`, the usage line to `src/tasks/help.js`, and a page to `docs/`. Update the README if it
covers the area. Add a decision below when it isn't obvious from the code.

## Decisions

### Mods

- A mod's `config.json` lists its levels and sound banks, and holds `ignored_dirs`, `root_packages` and resolve's
  `include` and `ignore`. vmb goes by it to know what a mod has, never by the mod's files. A missing section, or a
  missing file, reads as empty.
- vmb owns `scripts/mods/<mod>/levels.lua` and rewrites it from `config.json`. Everything else in a mod is the mod's.
  vmb makes a file only when it's missing and never edits one that exists, apart from adding entries to the mod's
  script, package and localization.
- `vmb create` always uploads a new Workshop item. It can't reuse an existing one.
- The visibility isn't checked. The uploader leaves the Workshop visibility as it is for any value but `public`,
  `friends` and `private`, and modders rely on that to keep a mod Unlisted. `keep_as_is` is the documented value.
- `.cfg` files are libconfig, which the Modding Tools' uploader reads with `libconfig.dll`. Read and write them with
  `src/lib/libconfig.js`, never with regexes.

### Building

- `vmb resolve` is its own step. Don't fold it into build or sync. It lists the game files a mod uses in
  `sources.txt`, from the Content and `source_dirs`. It only reads the engine's source types that name resources and
  the mod's Lua, since a script or a note in a mod can name paths the mod doesn't use.
- Every build compiles a staged copy of the mod and its `sources.txt` files in the temp folder. The copy leaves out the
  bundle folders, `ignored_dirs`, and dot files unless `include_dot_files` is set.
- Staging writes `bundle_stripping.sjson` with the mod's `.package` files as `root_packages`, or `config.json`'s
  `root_packages`. With `false`, the compiler builds every package it sees, the Modding Tools' `core` ones included.
- A build fills the mod's bundle folder before it touches the Workshop folder, so a locked Workshop file can't leave
  the bundle folder empty.

### Levels

- New levels go through Custom Missions Support. Each level's definition is its `level.lua`, which the generated
  `levels.lua` adds with `mod.levels:add`. The line that loads `levels.lua` goes under the script's `get_mod` line.
  `levels.lua` returns nil without Custom Missions Support, and the script returns then.
- A new level's files list every setting with the value it gets without it, and a short comment on what it does.
  A setting whose absence means something no value can say is a comment. The goal is a modder seeing what there is to
  change, not a playable level.
- `level_settings.lua` is read in the game and in Toolcenter test runs, so it can't use the mod or read the game's
  `LevelSettings`: test runs load it before the game defines its own levels. `packages` goes there. Test runs add them
  to the level's Content package instead of replacing it. A `packages` field in `level.lua` only reaches the game, and
  replaces `level_settings.lua`'s there.
- A new level gets question mark pictures in its folder. vmb copies them as they are, and the modder overwrites the
  PNGs. Their names include the mod's name, since level names only have to be unique within a mod.
- A level name the game or another mod already uses is refused. The game's names come from the files it loads levels
  from, DLCs included, not from every Lua file.
- Every level needs its own occlusion culling tome. A package can't list one before the editor computes it, so sync
  lists it once `world.tome` exists.
- `vmb remove` goes by `config.json` and updates it last, so a failed remove can be run again. It keeps the level's
  folder and the Content's link to it. `add` and `sync` don't clean up stale levels.

### The Content

- The Content is only needed for levels and sound banks. Without it, sync does nothing, and resolve only searches
  `source_dirs` and keeps the files `sources.txt` lists that it can't check.
- Toolcenter's compiler only sees changes in a linked folder when the link is made again, so sync always makes the
  links again.
- `editor_requires.lua` is added when it's missing. Without it, the level editor's Path Generator fails.
- Toolcenter test runs have no mods. vmb's files in the Content do what Custom Missions does in the game, then call the
  level's `toolcenter.lua`, if it has one: `level_settings(settings)`, `conflict_directors()`, `statistics()` and
  `terror_events(events)`. These are separate steps because the game builds `LevelSettings` before it loads
  `conflict_settings.lua`. vmb doesn't make `toolcenter.lua`, and checks for it with `Application.can_get`, since a
  `require` of a missing file crashes.
- Test runs skip two statistics Custom Missions adds: the completed difficulty, whose nil value crashed a won level,
  and the mission streak, whose careers other DLCs add later.
- A Content changed by a Steam update or set up by an older alpha is fixed by hand or by sync. There's no migration
  code for it.

### Sound banks

- `vmb add soundbank` exports a Wwise 2018.1 `.bnk` with the Modding Tools' exporter. It sets the bank's header to the
  game's version, which the game checks, and names the metadata after the bank, so banks from different Wwise projects
  don't overwrite each other's. An event's empty duration type becomes `"Unknown"`, as in the Modding Tools' example
  mods.
- `config.json` keeps each bank's `.bnk` path, relative to the mod, so `vmb update soundbank <mod>` exports every bank
  again.

### Watch

- `vmb watch` runs sync, resolve and build, in that order, on a changed mod. `watch_actions`, `--actions` and
  `--no-<action>` choose them. Sync runs once at start. Resolve only runs for mods with a `sources.txt`.
- It skips its own writes to `sources.txt` and `levels.lua`, the editor's working files and dot files, and waits until
  a changed file stops changing.

### Releases and updates

- A release only comes from a pushed version tag that matches `package.json`. A version with a `-` part is a
  pre-release.
- GitHub's `releases/latest` link skips pre-releases. While vmb 2 is in alpha, the README's download link names the
  newest alpha's tag. Change it in the commit that sets the version.
- `vmb self-update` only runs from the exe. It checks the zip's digest, then replaces `vmb.exe`, the templates,
  `resources` and `LICENSE` in vmb's folder, renaming each aside first so a failure restores them. Template edits are
  lost.
- The daily update notice keeps its date in `.vmb-update-check` in the user's folder, so `.vmbrc` isn't rewritten.
- A vmb 1 `.vmbrc` is converted when it's read. That migration is from 1.x, not between alphas.

## Plan: the levels package

A mod's levels go into a package of their own. The package loads when one of the levels loads, not when the game
starts. Resolve then leaves out of it the game resources that the game already has loaded at that point. This makes
level mods much smaller. The Red Moon Inn goes from 427 MB to 141 MB.

How it works:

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

Why this way:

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

Status:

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

## Writing

This covers comments, docs, the README, commit messages and everything vmb prints.

- Use short, plain sentences. Don't chain phrases with commas and colons.
- A message to the user says what to do and why. Don't print statements that don't help the user act.
- Comments say what the code does or why, in a line or two.
- Don't give a reason you haven't checked.
- The README and the docs explain how things work. They don't list what vmb currently has.

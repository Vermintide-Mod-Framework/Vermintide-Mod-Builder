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
- In the Content, vmb keeps its setup in files of its own. It only adds two hooks to Steam's files: an entry in
  `scripts/settings/dlc_settings.lua` and one in `resource_packages/boot_assets.package`.
- vmb rewrites what it owns whenever it differs from what vmb would write: its files, a level's package and terror
  events file in the Content, and its `DLCSettings.vmb` entry. It only adds to or takes from files it doesn't own: the
  mod's files a modder can edit, and Toolcenter's and Steam's files.
- `vmb remove` goes by `config.json`. `add` doesn't clean anything up. `generate` only deletes `levels.package`, once a
  mod has no levels.
- Output goes through `src/print.js`: `print.log`, `print.warn` and `print.error`, never `console` directly.
- A task returns its exit code. vmb never calls `process.exit`: Node exits once nothing is left running, so a command
  must not leave a process, timer or watcher open. `vmb watch` keeps running through its watchers.
- A command that takes mod names checks them all with `modTools.validateModNames` before any work. One bad name stops
  it, so a typo never leaves a command half done.

## Backwards compatibility

- Every change has to be backwards compatible with the releases since 2.0.0.
- Mods made with an earlier release keep working, without the modder changing them. That covers their `config.json`,
  the files vmb wrote for them, and the modder's `.vmbrc`.
- A new setting is optional. Without it, vmb does what it did before.
- Commands, flags and settings aren't renamed or removed, and what they do doesn't change.

## A new command or flag

Add the flags to `src/flags.js`, the usage line to `src/tasks/help.js`, and a page to `docs/`. Update the README if it
covers the area. Add a decision below when it isn't obvious from the code.

## Decisions

### Mods

- A mod's `config.json` lists its levels, sound banks and links, and holds `ignored_dirs`, `root_packages` and the
  `dependencies` section: `bundle`, `externalize`, `include`, `include_with_levels`, `exclude` and `packages`. vmb goes
  by it to know what a mod has, never by the mod's files. A missing setting, or a missing file, reads as empty.
- vmb owns `scripts/mods/<mod>/levels.lua`, `resource_packages/<mod>/levels.package` and `sources.txt`. Generate writes
  them whole. Everything else in a mod is the mod's. vmb makes a file only when it's missing and never edits one that
  exists, apart from adding entries to the mod's script, package and localization.
- `vmb create` always uploads a new Workshop item. It can't reuse an existing one.
- The visibility isn't checked. The uploader leaves the Workshop visibility as it is for any value but `public`,
  `friends` and `private`, and modders rely on that to keep a mod Unlisted. `keep_as_is` is the documented value.
- `.cfg` files are libconfig, which the Modding Tools' uploader reads with `libconfig.dll`. Read and write them with
  `src/lib/libconfig.js`, never with regexes.

### Building

- Generate may change the mod's files. It writes `sources.txt`, `levels.lua` and `levels.package`, and the setup in the
  Content. Build only works with what's already there. It never changes the mod's files, only its own output: the temp
  folder, the bundle folders and the Workshop folder. When build needs something the mod doesn't have, like
  `levels.package`, it stops and says to run generate.
- Build only asks for `levels.package` when the mod has the `levels.lua` that generate writes. A modder can list levels
  in `config.json` by hand and never run generate. Link and build then work, and the levels are the modder's to load.
- Generate lists the game files a mod uses in `sources.txt`, from the Content and `source_dirs`, only when the mod has
  `dependencies.bundle` on. Whether a mod bundles the game's files or uses them from the game's packages is the
  modder's choice, not something vmb guesses. `add level` turns it on. It only reads the engine's source types that name
  resources and the mod's Lua, since a script or a note in a mod can name paths the mod doesn't use.
- Every build compiles a staged copy of the mod and its `sources.txt` files in the temp folder. The copy leaves out the
  bundle folders, `ignored_dirs`, and dot files unless `include_dot_files` is set. It also leaves out the files the
  level editor writes for itself: level backups, the culling scene and the navmesh generator's files. They can be tens
  of megabytes a level, and they were copied on every build.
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
- `boss_spawning_method` is the exception: it's `"hand_placed"`, as in every mission of the game. Without it, the game
  crashes when it picks a boss patrol, since that way of spawning gives a patrol no route. The user chose this
  (2026-12-19).
- `level_settings.lua` is read in the game and in Toolcenter test runs, so it can't use the mod or read the game's
  `LevelSettings`: test runs load it before the game defines its own levels. `packages` goes there. Test runs add them
  to the level's Content package instead of replacing it. A `packages` field in `level.lua` only reaches the game.
- `dependencies.packages` in `config.json` is one list for the whole mod: game packages that load with the levels
  package. vmb adds it to every level's packages, which Custom Missions joins with the level's own. Generate never reads
  the level's Lua.
- A new level gets question mark pictures in its folder. vmb copies them as they are, and the modder overwrites the
  PNGs. Their names include the mod's name, since level names only have to be unique within a mod.
- A level name the game or another mod already uses is refused. The game's names come from the files it loads levels
  from, DLCs included, not from every Lua file. So are the names of the game's terror events files that no level key
  names (`generic`, `weaves`, the Chaos Wastes' and Weaves' levels), from a fixed list. A level of that name would use
  the game's file in Toolcenter, and removing it would delete the game's file.
- Every level needs its own occlusion culling tome. A package can't list one before the editor computes it, so generate
  lists it once `world.tome` exists.
- Generate warns when a game package in `config.json` loads a tome, as some `_meta` packages do. That tome conflicts
  with the level's own. It reads the packages' files in the Content and follows the packages they list. A package the
  Content doesn't have gets no warning.
- A mod's levels and tomes go in `levels.package`, not the mod's own package. It loads with the levels, after the game's
  packages for the level. One package serves all the mod's levels, so shared resources aren't bundled twice.
- With `dependencies.externalize`, `levels.package` has `IGNORE_DEPENDENCIES` and lists what the levels use, minus
  what's loaded by then. The engine only loads a package once everything it uses is loaded, so this can't work in a
  package that loads at game start. `vmb create` turns it on, since most modders never change the setting. A game
  update can break such a mod until generate and build run again. A `config.json` without it reads as off, though the
  docs call it on by default; the user chose not to change that (2026-12-19). Generate
  doesn't check that `bundle` is on: adding a level turns it on.
- That list comes from the same scan as `sources.txt`, plus the mod's own files and the Modding Tools' `core`. It
  doesn't follow `.texture` files, which name their source image, or the editors' own files, which name preview files.
  A unit's `.flow` isn't listed, since it's compiled into the unit.
- An `include_with_levels` entry is listed in an externalized `levels.package` even when a loaded game package has it.
- Whatever the mod's own package lists stays out of `levels.package`, `include_with_levels` entries too. The compiler
  builds a resource two packages list into both bundles, so it would ship twice (built and checked, 2026-12-22).
- `vmb remove` goes by `config.json` and updates it last, so a failed remove can be run again. It keeps the level's
  folder and the Content's link to it. It runs generate afterwards.

### The Content

- The Content is only needed for levels and links. Without it, generate sets up nothing there. It only searches
  `source_dirs` and keeps the files `sources.txt` lists that it can't check. `add soundbank` exports the bank with the
  Modding Tools and leaves out its link.
- Toolcenter's compiler only sees changes in a linked folder when the link is made again. Watch makes the links again
  on every change, and `vmb link` does it on its own. Generate doesn't touch them.
- A mod needs a link `<folder>/<mod>` for each folder `config.json` says it uses: `levels` for its levels, `wwise` for
  its sound banks, and each folder in `links`. Each link depends only on its own entry, so a mod without levels gets
  its banks and folders linked too. Link and watch make those links. Remove, link and watch delete the mod's other links.
- Link and watch also delete vmb's links to a mod that's gone from the mods folder, since the level editor crashes on
  them. vmb only deletes its own links: a link `<folder>/<name>` in the Content that leads to the same folder of the
  mod `<name>` in the current mods folder. Links to anywhere else are someone else's.
- `links` in `config.json` has an entry for each folder at the top of the Content that the mod links. For each
  one, the Content gets a link `<folder>/<mod>` that leads to the same folder in the mod, as for levels, so the files
  have the same paths in the game and the Content. `levels` and `wwise` aren't allowed, since vmb links those itself.
  `vmb add link` makes the mod's folder, lists it and links it. `vmb remove link` takes the folder out of `links`, and
  the link is deleted the way the others are, as one nothing in `config.json` needs. The mod's folder stays.
- vmb 2.0.0 wrote `links` as a list of folder names. `modConfig.read` turns a list into the object, so mods with one
  work in every command, and the next command that writes the file saves the object.
- `vmb_levels.lua` records each level's mods folder. Generate, link and watch take a level out of the Content when its
  mod's folder is gone or its `config.json` no longer lists it. They only do this for levels of the current mods folder,
  so several mods folders can share one Content.
- `editor_requires.lua` is added when it's missing. Without it, the level editor's Path Generator fails.
- Toolcenter test runs have no mods. vmb's files in the Content do what Custom Missions does in the game, then call the
  level's `toolcenter.lua`, if it has one: `level_settings(settings)`, `statistics()`, `terror_events(events)` and
  `settings_loaded()`. vmb doesn't make `toolcenter.lua`, and checks for it with `Application.can_get`, since a
  `require` of a missing file crashes.
- `settings_loaded()` is for the game's tables vmb doesn't set up. In the game a mod's script adds to those. Toolcenter
  has no mods, so the level needs a point at boot where the tables exist. The game loads level settings first, from
  `darkness_system.lua` while it loads its entity systems, before `DialogueSettings` exists. So `vmb_level_data.lua`
  calls it: the last vmb file the game loads at boot, listed in the DLC conflict files, from `state_ingame.lua` once the
  entity systems and statistics are loaded, and before the network lookups. A level's `dialogue.lua` is added there
  too, by the level's name, since the dialogue system reads it when the level starts. Custom Missions adds it by the
  level's key. So is its `mission_templates.lua`: templates are tables of functions, and the level's files are Lua, so
  they're data like the rest. So are its missions: the game skips a level's `terror_events_<level>.lua` when it has
  `no_terror_events` or `override_file_ending`, so the missions can't be added from there. They still go in before
  the network lookups give each mission its id.
- `vmb_dialogue_lookup.lua` adds the names of the lines in the levels' dialogue files to the game's dialogue lookup,
  since the game crashes when it plays a line without a network id (2026-12-29). The game runs it with the DLCs' lookup
  files, in no fixed order, and crashes at a name that's there twice. So it skips the lines the game and all its DLCs
  have. Custom Missions adds the lines in the game.
- A level's challenges are in its `achievements.lua`, so Toolcenter can read them: `level.lua` uses the mod
  (2026-12-20). An achievement's statistic is `<mod>_<level>_<id>` in both Custom Missions and Toolcenter, not named
  after the level's key, which has the Workshop id only in the game. So a level's flow can name the statistic and it
  works in both, with no Workshop id in a level file. `vmb_statistics.lua` adds each achievement's statistic, and
  sets `DLCSettings.vmb.statistics_lookup` at runtime, as the list comes from the levels. The lookup is needed because
  the game sends a counted statistic to clients by its lookup index, also from the "Increment All Players Statistics"
  flow node.
  `vmb_statistics_database.lua` creates the statistics for each player as the player registers. The game reads a
  statistic's saved value when a time challenge completes, and without a `database_name` that's nil until the
  statistic is written. A `database_name` would send them to PlayFab when a level is won.
  `vmb_level_data.lua` adds a timed achievement's `time_limit` and `difficulty` to `QuestSettings`, as Custom Missions
  does: the game's time challenge steps crash without them. A time challenge step in the level's terror events names
  the statistic in full, `<mod>_<level>_<id>`, as the flow node does. Neither vmb nor Custom Missions rewrites the
  level's terror events.
- A level's entries in the game's conflict tables are in its `conflict_settings.lua`: data by table, then entry name,
  so Custom Missions and Toolcenter read the same file. Each table's key is the game table's name in snake_case
  (`conflict_directors` for `ConflictDirectors`), like the keys of the level's other files. Only the tables Custom Missions knows how to set up are
  allowed, the same list in both. Each new entry gets the set-up the game gives its own. In Toolcenter the game does
  most of it, since vmb's file loads with the DLC conflict files: vmb only sets up the hordes, which the game sets up
  before. An entry replaces one of the same name, as a DLC's would: the user didn't want names checked. Neither picks a director for the level: `conflict_settings` in
  `level_settings.lua` does, and a path marker's `roaming_set` picks one for a zone. The editor writes that name into
  `world_spawn_zones.lua`, so the names are used as they are, the same in Toolcenter and the game. `toolcenter.lua`
  has no function for conflict settings.
- The tables are only those the game looks entries up in by name: `conflict_directors`, `horde_compositions`,
  `horde_compositions_pacing`, `horde_wave_compositions` and `patrol_formations` (2026-12-17). A director's horde,
  pacing, intensity, boss, specials, roaming and pack spawning settings are only read from the director, so they go
  straight into it. `PackDistributions` is only read under a fixed name
  (`spawn_zone_baker.lua`). The game builds the dice of horde and pack spawning settings only for those in its named
  tables, so vmb and Custom Missions build them for a director's own when they set up the director.
- A level's entries in the game's other tables are in its `game_tables.lua`, in the same form (2026-12-17). For now it
  takes area damage templates (`area_damage_templates`, `AreaDamageTemplates.templates`). The user chose a file of its
  own over `conflict_settings.lua`, since these aren't conflict settings, and the name `game_tables` since not every
  table it may take is a template (pickups, objective lists). The game sends these names as network indices, and
  Custom Missions takes them from this file, so the level doesn't list them by hand. vmb's file requires the game's
  area damage templates first, so a level's template can use one of them.
- It also takes explosion templates (`explosion_templates`, `ExplosionTemplates`), which the Trigger Explosion flow
  node takes by name. The game's only set-up for them is their `name` (`explosion_templates.lua`), which vmb and Custom
  Missions give a level's too. `weapons.lua` loads that file with `dofile`, which would empty the table if it ran after
  vmb's file. Following the boot's top-level requires, it runs before `conflict_settings.lua`, and nothing loads it
  again before the network lookups (read from the source, 2026-12-17).
- And buffs and group buffs (`buff_templates`, `group_buff_templates`), as the user asked (2026-12-17). The game has
  a level buff of its own: Bogenhafen's city level gives every hero `blightreaper_curse` with the Add Group Buff flow
  node, which takes a group buff by name, and the group buff names the buff. A level's buff uses the game's buff
  functions, perks and icons: a new buff function would be code in another table. The game's set-up of its buffs is
  for talents' texts, burn variants and DLCs' sub-buffs (`buff_templates.lua`), which a level's buff doesn't need.
  Both files load with `entity_system.lua`, before `conflict_settings.lua`, and nothing loads them again.
- Other tables were checked and left out (2026-12-17):
  - Not reachable from a level: damage blob templates (only the warpfire thrower), spawn unit templates (code a client
    asks the server to run), objective lists (only Versus and Weaves register them), projectile units (weapon data)
    and drone templates (only a Chaos Wastes boon).
  - Need more set-up than an entry: pickups (grouped, weights normalised per group, a husk for a new unit), damage
    profiles (power level lookups and a `_no_damage` copy), interactions (`InteractionHelper.interactions`, default
    client functions, and 64 at most), liquid area damage templates (their name is a damage source, and their functions
    are named on the parent table) and damage wave templates (`ai_query_distance`).
  - Tied to particular enemies and careers: tentacle, vortex and beastmen standard templates.
- Test runs skip two statistics Custom Missions adds: the completed difficulty, whose nil value crashed a won level,
  and the mission streak, whose careers other DLCs add later.
- A Content changed by a Steam update or set up by an older alpha is fixed by hand, or by link and generate. There's no
  migration code for it.

### Sound banks

- `vmb add soundbank` exports a Wwise 2018.1 `.bnk` with the Modding Tools' exporter. It sets the bank's header to the
  game's version, which the game checks, and names the metadata after the bank, so banks from different Wwise projects
  don't overwrite each other's. An event's empty duration type becomes `"Unknown"`, as in the Modding Tools' example
  mods.
- `config.json` keeps each bank's `.bnk` path, relative to the mod, so `vmb update soundbank <mod>` exports every bank
  again. A bank vmb didn't export is listed without one, and update skips it.
- A level names a sound's event, never its bank. The scans look events up in the `.wwise_metadata` files, the game's
  and the mod's own, which list each bank's events, and follow them to the bank. The mod's banks and the game's are
  found the same way, so a bank that only a level plays, like its music, loads with the levels without being listed.
  Events only Lua names aren't followed.
- A "Register Sound Environment" flow node names its ambient sound without `Play_`, which the game adds. The scans add
  it for that node's setting alone, since other names in a level, like an enemy's, can match an event too.
- For a mod with levels, `add soundbank` lists a new bank in `dependencies.include_with_levels`, so it loads with the
  levels even when only the mod's scripts play it. For a mod without levels, it lists
  it under `wwise_dep` in the mod's own package, which loads at game start. The modder moves a bank between the two to
  change when it loads. Adding a bank again leaves it where it is. `remove soundbank` takes it out of both.
- `dependencies.include_with_levels` in `config.json` adds what the scan can't find to `levels.package`. The mod's own
  package is for what loads at game start.

### Watch

- `vmb watch` runs generate and build, in that order, at start and on a changed mod. `--no-generate` and `--no-build`
  turn one off. With both, watch only makes the links.
- At start and on a change, watch first makes the mod's links in the Content again, on their own. Toolcenter needs
  that to compile a level saved in the editor, and it shouldn't wait for the generate scan and the build.
- It skips its own writes to `sources.txt`, `levels.lua` and `levels.package`, the editor's working files and dot
  files. It waits until a changed file stops changing.
- Watching several mods, a mod that changes while another mod builds can run twice: its own writes come in before
  watch notes them as its own. The user chose not to look into it (2026-12-19).

### Releases and updates

- A release only comes from a pushed version tag that matches `package.json`. A version with a `-` part is a
  pre-release.
- `vmb self-update` only runs from the exe. It checks the zip's digest, then replaces `vmb.exe`, the templates,
  `resources` and `LICENSE` in vmb's folder, renaming each aside first so a failure restores them. Template edits are
  lost.
- The wiki is this repo's own, and `docs/` is its source. `wiki.yml` replaces every page of the wiki with `docs/`, so a
  page edited or added on the wiki itself is lost at the next run. It runs when a push to master changes `docs/`, with
  the workflow's own token.
- The daily update notice keeps its date in `.vmb-update-check` in the user's folder, so `.vmbrc` isn't rewritten.
- A vmb 1 `.vmbrc` is converted when it's read.

## Writing

This covers comments, docs, the README, commit messages and everything vmb prints.

- Use short, plain sentences. Don't chain phrases with commas and colons.
- A message to the user says what to do and why. Don't print statements that don't help the user act.
- Comments say what the code does or why, in a line or two.
- Don't give a reason you haven't checked.
- The README and the docs explain how things work. They don't list what vmb currently has.

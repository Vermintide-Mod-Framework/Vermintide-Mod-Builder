<img align="right" alt="Vermintide Mod Builder" src="./logo/256.png">

## Vermintide Mod Builder

A Windows CLI program created to ease the ever-growing pain of creating, building and uploading mods for Vermintide 2. Vermintide 1 mods are made with [vmb 1.8](https://github.com/Vermintide-Mod-Framework/Vermintide-Mod-Builder/releases/tag/1.8.4).

Made in [Node.js](https://nodejs.org/en/) 26. Compiled with [pkg](https://github.com/yao-pkg/pkg). MIT licensed.

### Prerequisites

1. Vermintide Mod SDK must be installed. Look for _"Warhammer: Vermintide 2 SDK (Alpha)"_ in the Tools section in your Steam library.
2. Steam must be running for creating, publishing and uploading mods.
3. Subscribe to [Vermintide Mod Framework](https://steamcommunity.com/sharedfiles/filedetails/?id=1369573612) on Steam workshop and make sure that it is the first mod in the list in the launcher if you want VMF-dependent mods to work.

### Quickstart Guide

1. Download and export **[the latest release](https://github.com/Vermintide-Mod-Framework/Vermintide-Mod-Builder/releases/latest)**.
2. Run `vmb config` to create default .vmbrc config file in the folder with the executable.
3. Run `vmb create <mod_name>` to create a new mod. This will create a new VMF-dependent mod in the `mods` folder from a template and then open a steam workshop page where you will have to subscribe to the mod in order for the game to recognize it.
4. The main functionality of your mod should be added to `<mod_name>/scripts/mods/<mod_name>/<mod_name>.lua`.
5. To build the mod, run `vmb build <mod_name>`.
6. To upload an updated version of your mod, run `vmb upload <mod_name>`.
7. To re-publish a mod if you deleted it from the workshop, run `vmb publish <mod_name>`.
   You'll need to delete the `published_id` line from the mod's .cfg file when re-publishing.
8. To submit a mod for sanctioning, follow these steps:
   1. Set `apply_for_sanctioned_status` to true in the mod's .cfg file.
   2. `vmb build mod --source`
   3. `vmb upload mod`

### Usage

    vmb <command> [command-specific params]

`vmb help` prints the overview, and `vmb help <command>` a command's page. The pages are in [docs](docs), are packed into the executable, and are published to the **[wiki](https://github.com/Vermintide-Mod-Framework/Vermintide-Mod-Builder/wiki)** by the `VMB wiki` workflow, which you run by hand. It replaces the wiki's pages with `docs`, so edit the pages there, not on the wiki. The workflow pushes to the repo in the `WIKI_REPO` variable (`owner/name`) with the token in the `WIKI_TOKEN` secret.

### Workshop visibility

`visibility` in a mod's `itemV2.cfg` is `public`, `friends`, `private` or `keep_as_is`. The game's uploader sets the first three on every upload. With `keep_as_is` it leaves the visibility as it is on the Workshop, which is how to keep a mod Unlisted, since the uploader can't set that. Any other value is an error.

### Using the game's resources

A mod can only use resources the compiler can find: its own folder and the SDK's `core` folder. To use the game's resources too, such as its units, it takes them from the Modding Tools Content, which vmb finds through Steam.

`vmb resolve <mod_name>` finds the files the mod uses there: it follows the resource paths the mod's files refer to, and the paths those files refer to in turn. It lists them in `sources.txt` in the mod's folder, one per line, so you can see what the mod takes from the game and commit it with the mod. Run it again whenever the mod starts using something new. The mod's own files are never listed, even where a source folder links to them, as the Content does to a mod's levels: the build takes them from the mod's folder. The game's Lua and packages are never taken, and its `global.script_flow_nodes` always is: the compiler only reads top-level files from its source folder, and the game's units' flow needs the game's flow nodes.

The `resolve` section of the mod's `config.json` changes what is taken:

```json
"resolve": {
	"ignore": ["units/beings/enemies/**"],
	"include": ["units/props/barrel_01"]
}
```

- `ignore`: game files that aren't taken, nor anything they refer to, such as resources the mod uses from the game's own packages while it runs
- `include`: game files that are taken, with what they refer to, even though none of the mod's files names them, such as a resource whose path the mod's Lua puts together

Each entry is a resource path, with or without the file's extension. `*` stands for any part of a folder or file name, and `**` for any number of folders. `ignore` wins over `include`. `vmb create` makes `config.json` with empty `levels` and `resolve` sections.

`vmb build` then copies the mod and the files in its `sources.txt` to `source` in the mod's temp folder, and compiles from there. The compiler compiles everything in its source folder, and the Content is the whole game, so it can't be given to it as it is. A mod without a `sources.txt` builds from its own folder as before.

To take resources from other folders too, list them in `source_dirs` in .vmbrc: the folders that resource paths start from, like the Content's `content` folder.

### Making levels

The level editor only works in its project, the Modding Tools Content. `vmb add level <mod_name> <level_name>` keeps the level in the mod and lets the editor work on it there. Levels are put on the game's map by the Custom Missions mod.

In the mod:

- it lists the level in `config.json` in the mod's folder, vmb's list of the mod's levels
- it makes the level's folder, `levels/<mod_name>/<level_name>`: `world.level`, a level with the game's skydome and one of its environments, and `level.lua`, the level's definition for Custom Missions, which reads the level's `level_settings.lua`, `missions.lua` and `terror_events.lua`
- it writes `scripts/mods/<mod_name>/levels.lua`, which adds every level in `config.json` to the game. vmb writes this file again whenever it changes the levels, so don't edit it
- the first time, it adds a line that runs `levels.lua` to the mod's script, and for each level, the level to the mod's package and its name and an empty description to the mod's localization
- it runs `vmb resolve` for the mod, so `sources.txt` lists the game's files the level uses, such as its skydome and environment, and the mod builds

All the other files are yours: vmb makes each once, when it's missing.

In the Content:

- it links the Content's `levels/<mod_name>` folder to the mod's, so the editor opens and saves the mod's own files, and anything else under that folder, such as the level's units, is in the Content too. If the mod has its own sound banks in `wwise/<mod_name>`, it links that folder too, since the game only loads banks from `wwise`
- it registers the level with the Content's `mod_tools` DLC, as `LevelSettings.<level_name>` with the level's `level_settings.lua`, so it can be played from ToolCenter with `-auto-host-level <level_name>`, and gives editor test runs the level's missions and terror events
- it adds `editor_requires.lua` to the Content if it doesn't have one. The level editor loads it on startup, and without it the editor's Path Generator fails with an error such as `loop or previous error loading module 'scripts/settings/dlcs/morris/morris_buff_settings'`. After it's added, compile in ToolCenter and restart the level editor
- it gives the level the game's level statistics in the `mod_tools` DLC, which the game reads when a level is won. In the game, the Custom Missions mod makes them, but no mods load in a game run from ToolCenter

`vmb remove level <mod_name> <level_name>` takes the level out of `config.json`, `levels.lua`, the mod's package and localization, and the Content. It keeps the level's folder, so delete that yourself if you don't need it.

`vmb sync <mod_name>` writes `levels.lua` again and sets the Content up again for every level in `config.json`. Use it when the Content lost what `vmb add level` put there, as a reinstall, a file check or an update of the Content can do, or after moving the mod. It only adds what is missing in the Content.

ToolCenter's compiler only recompiles files its folder watcher reports as changed, and the watcher doesn't see changes inside the Content's links to a mod. So changes made in the mod's folder, outside the editor, aren't compiled. `vmb refresh <mod_name>` makes the mod's links in the Content again, which the watcher does see: compile in ToolCenter after it, and the changed files are compiled.

### Watching mods

`vmb watch` runs actions on a mod whenever its files change. By default it runs all of them, always in this order:

- `sync`: `vmb sync`, for a mod with levels in its `config.json`
- `resolve`: `vmb resolve`, for a mod that has a `sources.txt`
- `build`: `vmb build`
- `refresh`: `vmb refresh`, for the links the Content already has to the mod. With it, a level saved in the editor is compiled when you play it from ToolCenter.

`watch_actions` in `.vmbrc` picks which of them run; the order they're listed in doesn't matter. `--no-sync`, `--no-resolve`, `--no-build` and `--no-refresh` turn one off for a run, such as `vmb watch my_mod --no-build`.

Every level needs an occlusion culling tome. The level editor can't compute one for an empty level, and a package that lists a missing tome won't build, so a new level has none. Once the level has geometry, compute occlusion culling in the editor and run `vmb sync <mod_name>`: it lists `world.tome` in the mod's package and the Content's level package. Until then, it warns that the level has no tome.

### Building VMB executable

It needs Node.js 26 and [pnpm](https://pnpm.io/).

    pnpm install
    pnpm build

Alongside the executable, a zip archive will be created with template and mods folders included. `pnpm exe` builds only the executable.

### Releasing

A pre-release is published from any branch by pushing a tag with its version, which has a pre-release part:

1. Set `version` in `package.json`, such as `2.0.0-alpha3`, and commit it.
2. Tag that commit with the same version and push the tag:

   ```
   git tag 2.0.0-alpha3
   git push origin 2.0.0-alpha3
   ```

The `VMB pre-release` workflow then runs the tests, builds the executable and the zip, and publishes the zip as a GitHub pre-release named "VMB v2.0.0-alpha3", with notes of the changes since the last release. It fails if the tag isn't the version in `package.json`.

A version without a pre-release part, such as `2.0.0`, is released when it is pushed to master, by the `VMB build` workflow.

### Formatting and linting

    pnpm format
    pnpm lint

`pnpm format` formats the code with Prettier, set up in `.prettierrc.json`: four spaces, single quotes, lines up to 120 characters. `.prettierignore` leaves out Markdown, JSON, the templates and the vendored minimist. `pnpm lint` checks the code with ESLint, set up in `eslint.config.js`: ESLint's recommended rules and a few more that catch mistakes. `pnpm lint:fix` fixes what it can on its own. The workflows run `pnpm format:check` and `pnpm lint` before the tests.

### Tests

    pnpm test

runs the unit tests in `tests`, with Node's own test runner. They work on temporary folders, with a stand-in for the Modding Tools Content, and need neither the game, the SDK nor Steam. `pnpm test:steam` runs the old end-to-end test in `vmb-test.js`, which creates, builds, publishes and uploads a mod.

<img align="right" alt="Vermintide Mod Builder" src="./logo/256.png">

## Vermintide Mod Builder

A Windows CLI program created to ease the ever-growing pain of creating, building and uploading mods for Vermintide 2. Vermintide 1 mods are made with [vmb 1.9.1](https://github.com/Vermintide-Mod-Framework/Vermintide-Mod-Builder/releases/tag/1.9.1).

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

See **[wiki](https://github.com/Vermintide-Mod-Framework/Vermintide-Mod-Builder/wiki)** or `vmb help <command>`.

### Workshop visibility

`visibility` in `itemV2.cfg` can be `public`, `friends`, `private` or `keep_as_is`. The uploader can't make a mod Unlisted, so set it to `keep_as_is` to keep whatever visibility the mod has on the Workshop. Any other value works like `keep_as_is`.

### Using the game's resources

The compiler only sees the mod's folder and the SDK's `core` folder. To use the game's units, textures and so on, the mod has to take them from the Modding Tools Content.

`vmb resolve <mod_name>` finds the game files the mod references, and the files those reference, and lists them in `sources.txt` in the mod's folder. Commit it with the mod, and run `vmb resolve` again when the mod starts using something new. The game's Lua and packages are never included.

`vmb build` copies the mod and the listed files to the temp folder and builds from there.

To change what gets included, add a `resolve` section to the mod's `config.json`:

```json
"resolve": {
	"ignore": ["units/beings/enemies/**"],
	"include": ["units/props/barrel_01"]
}
```

- `ignore` - files to leave out, along with everything they reference. Use it for resources the mod loads from the game's packages.
- `include` - files to add even though nothing references them, e.g. a path the mod's Lua builds at runtime.

Paths can be given with or without extension. `*` matches any part of a name, `**` any number of folders.

To look in other folders besides the Content, add them to `source_dirs` in .vmbrc.

### Making levels

The level editor only works inside the Modding Tools Content. `vmb add level <mod_name> <level_name>` creates the level in the mod and links it into the Content, so the editor saves straight to the mod. The level is added to the game by the Custom Missions mod.

In the mod, it adds the level to `config.json`, creates the level's files in `levels/<mod_name>/<level_name>`, and adds the level to the mod's script, package and localization. It also writes `scripts/mods/<mod_name>/levels.lua`, which vmb regenerates, so don't edit it. Then it runs `vmb resolve`.

In the Content, it links `levels/<mod_name>` to the mod (and `wwise/<mod_name>`, if the mod has sound banks), and registers the level so you can play it from ToolCenter with `-auto-host-level <level_name>`. ToolCenter runs the game without mods, so vmb's files in the Content set the level up there. To add code for ToolCenter test runs, put a `toolcenter.lua` in the level's folder that returns a table of functions. After each step, vmb's files call the function of the same name, if there is one: `level_settings(settings)`, `conflict_directors()`, `statistics()` and `terror_events(events)`. It can't use the mod. It also adds `editor_requires.lua` if it's missing. Without it, the editor's Path Generator fails with `loop or previous error loading module 'scripts/settings/dlcs/morris/morris_buff_settings'`. Restart the editor after it's added.

A new level gets three question mark pictures in its folder: `level_image.png` for the map (168 by 168), `small_level_image.png` for the lobby browser (97 by 58) and `loading_screen.png` (1920 by 1080). To use your own, overwrite them with pictures of the same size. The `resources` folder next to vmb.exe helps with that. Use `level_image_mask.png` as a layer mask to cut the map picture to the game's octagon. Put `small_level_image_overlay.png` over the small picture to add the game's black edge, and `loading_screen_overlay.png` over the loading screen to add the game's dark bands where the loading text goes.

A new level has no occlusion culling tome, since the editor can't compute one for an empty level. Once the level has geometry, compute occlusion culling in the editor and run `vmb sync <mod_name>` to add the tome to the packages.

`vmb remove level <mod_name> <level_name>` undoes `vmb add level`, but keeps the level's folder.

`vmb sync <mod_name>` sets the mod's levels up in the Content again. Use it after reinstalling or updating the Content, or after moving the mod. Run `vmb sync` with no mod name to sync every mod.

ToolCenter doesn't notice changes made to the mod's files outside the editor. Run `vmb sync <mod_name>` and then compile in ToolCenter. Sync makes the Content's links to the mod again, which makes ToolCenter see the changes.

### Adding sound banks

Make the bank in Wwise 2018.1, the version the game uses. Then run `vmb add soundbank <mod_name> <file_path>` with the `.bnk` file Wwise generated, in the folder Wwise generated it in. The bank is named after the file. vmb runs the SDK's Wwise exporter on it, fixes what the game can't load, and writes the bank's files to `wwise/<mod_name>`. It lists the bank in `config.json` and the mod's package, and in the Content it lists it in the packages of the mod's levels so ToolCenter test runs can play it.

vmb keeps the bank's file in `config.json`. After changing banks in Wwise, run `vmb update soundbank <mod_name> <bank_name>` to export one again, or `vmb update soundbank <mod_name>` for all of them. `vmb remove soundbank <mod_name> <bank_name>` deletes the bank's files and takes it out of the packages.

### Watching mods

`vmb watch` runs these actions on a mod whenever its files change, in this order:

- `sync` - if the mod has levels. This also makes ToolCenter compile levels saved in the editor.
- `resolve` - if the mod has `sources.txt`
- `build`

Set `watch_actions` in .vmbrc to choose which ones run. For a single run, pick them with `--actions sync,build`, or skip one with `--no-sync`, `--no-resolve` or `--no-build`.

When it starts, it runs `sync` once for each mod, to catch up on changes made while it wasn't running.

### Updating vmb

`vmb self-update` installs the newest release from GitHub in vmb's folder, and `vmb self-update --pre` takes pre-releases too. It replaces `vmb.exe`, `.template`, `.template-vmf`, `resources` and `LICENSE`, so changes you made to a template are lost. Your mods are left alone. Once a day, other commands also check for a new version. While a newer one is out, they say so at the end.

### Building VMB executable

It needs Node.js 26 and [pnpm](https://pnpm.io/).

    pnpm install
    pnpm build

Alongside the executable, a zip archive will be created with template and mods folders included. `pnpm exe` builds only the executable.

### Releasing

To publish a release, set `version` in `package.json` (e.g. `2.0.0`, or `2.0.0-alpha3` for a pre-release), commit, then tag the commit with the same version and push the tag:

    git tag 2.0.0
    git push origin 2.0.0

The `VMB release` workflow tests, builds and publishes it, as a pre-release if the version has a suffix like `-alpha3`. It stops if the tag isn't the version in `package.json`. Nothing is released without a tag.

### Formatting and linting

    pnpm format
    pnpm lint

Prettier formats the code (`.prettierrc.json`) and ESLint checks it (`eslint.config.js`). `pnpm lint:fix` fixes what it can. The workflows check both before running the tests.

### Tests

    pnpm test

Runs the unit tests in `tests`. They don't need the game, the SDK or Steam. `pnpm test:steam` runs the old end-to-end test in `vmb-test.js`, which creates, builds, publishes and uploads a mod.

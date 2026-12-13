Generate the files vmb maintains for all or specified mods.

    vmb generate [<mod_name1> <mod_name2>...] [--externalize] [--no-externalize]

### Description

Generate the files vmb maintains in the mod's folder and, for a mod with levels, in the Modding Tools Content. These files are needed to bundle the game's assets with the mod and to load the mod's levels. If no mod name is specified, files will be generated for all mods.

In the mod's folder:

- `sources.txt` - the game's assets to bundle with the mod.
- `scripts/mods/<mod_name>/levels.lua` - adds the mod's levels to Custom Missions Support.
- `resource_packages/<mod_name>/levels.package` - the mod's levels and the assets the levels use.

Don't edit these files. They are rewritten every time.

In the Modding Tools Content, so the levels can be opened in the level editor and run from Toolcenter:

- `resource_packages/levels/<mod_name>/<level_name>.package` - the level's package.
- `scripts/settings/terror_events/terror_events_<level_name>.lua` - the level's terror events.
- `scripts/settings/dlcs/vmb/` and `resource_packages/dlcs/vmb.package` - vmb's own files, which add the levels of all mods to the game.
- `scripts/settings/dlc_settings.lua` and `resource_packages/boot_assets.package` - the game's own files. An entry that loads vmb's files is added to each.
- `editor_requires.lua` - made if it's missing. The level editor's Path Generator fails without it.

Run it:

- When the mod starts using a new asset from the game.
- After the level editor creates new files in the mod's folder.
- After reinstalling or updating the Modding Tools Content.

[watch](Command-Watch) runs it when it starts and every time the mod's files change. [add level](Command-Add) runs it too.

### sources.txt

A mod needs `sources.txt` to bundle assets from the game, because the compiler only sees the mod's own folder. The assets are taken from the Modding Tools Content.

`sources.txt` is only written when `bundle` is set to `true` in the `dependencies` section of the mod's `config.json`. [add level](Command-Add) turns `bundle` on, since levels use the game's assets. A mod that only has scripts doesn't need `bundle` on, since scripts don't use the Content.

An asset is listed when its path is in quotes, like `"units/props/barrel_01"`, in one of the mod's `.lua` files or in one of the mod's levels, units, materials and other asset files. The assets that the listed asset uses are listed too.

A path ending with `*`, like `"units/props/inn/*"`, lists every asset in that folder.

Folders whose names start with a dot and the mod's `ignored_dirs` aren't searched.

To change which assets are listed, set these in the `dependencies` section of the mod's `config.json`:

    "dependencies": {
        "include": ["units/props/barrel_01"],
        "exclude": ["units/beings/enemies/**"]
    }

- `include` - assets to list even though no file names them, e.g. a path the mod's Lua builds at runtime.
- `exclude` - assets to leave out, along with the assets they use. Use it for assets the mod loads from a game package.

Paths can be given with or without extension. `*` matches any part of a name, `**` any number of folders.

### levels.package

A mod with levels has two packages in `resource_packages/<mod_name>`:

- `<mod_name>.package` - the mod's own package. Edited by hand. Loads when the game starts.
- `levels.package` - written by vmb. Loads when one of the mod's levels starts. Contains every level in `levels/<mod_name>` and the assets the levels use.

To have an asset loaded all the time, and not only during the mod's levels, list the asset in the mod's own package. Do this for a sound bank the mod plays outside its levels, and for a level that isn't played through Custom Missions.

To load a game package together with the mod's levels, add the game package to `packages` in the `dependencies` section:

    "dependencies": {
        "packages": ["resource_packages/levels/inn"]
    }

If the levels need an asset that isn't in `levels.package`, like a unit or a sound bank the mod's scripts use during a level, add the asset to `include_with_levels` in the `dependencies` section. Do the same if the game crashes with "Resource not loaded" for an asset the levels use:

    "dependencies": {
        "include_with_levels": ["units/props/barrel_01", "wwise/level_magnus_tower"]
    }

#### Making the bundle smaller

By default, every asset the levels use is bundled, including assets the game already has loaded. To not bundle those, set `externalize` to `true` in the `dependencies` section of the mod's `config.json`. Assets from these packages are then not bundled:

- The packages the game always has loaded.
- The game packages in `packages`.
- The mod's own package.

With `externalize` on:

- Run `generate` and `build` again after each game update. Until then, the mod can crash the game, because a game package may have changed.
- A game package listed only in a level's `level_settings.lua` is loaded, but the game package's assets are still bundled. List the game package in `packages` as well.
- [info](Command-Info) shows which game packages contain the most of the assets that are still bundled.

### Parameters

`--externalize` - doesn't bundle assets the game already has loaded. You can also enable this by setting `externalize` in the mod's `config.json` to `true`.

`--no-externalize` - bundles every asset the levels use, even if `externalize` is set in the mod's `config.json`.

### Notes

- To look for assets in other folders besides the Content, add the folders to `source_dirs` in .vmbrc.
- If the Modding Tools Content isn't installed, only `source_dirs` are searched, and the levels aren't set up in the Content. Assets already in `sources.txt` that can't be found there stay listed. `externalize` needs the Content.

Write the files vmb keeps in all or specified mods, and set up their levels in the Modding Tools Content.

    vmb sync [<mod_name1> <mod_name2>...] [--externalize] [--no-externalize]

### Description

Sync writes these files in each mod. If no mod name is specified, all mods will be synced.

- `sources.txt` - the game's files the mod uses. [build](Command-Build) compiles them along with the mod.
- `scripts/mods/<mod_name>/levels.lua` - adds the mod's levels to Custom Missions Support.
- `resource_packages/<mod_name>/levels.package` - the mod's levels. See The levels package below.

Don't edit these files. Sync replaces them.

For a mod with levels, sync also sets them up for the level editor and Toolcenter again, the way [add](Command-Add) did.

Run it:

- When the mod starts using something new from the game.
- After the level editor makes a level's `world.tome`.
- After reinstalling or updating the Modding Tools Content.
- After moving the mod's folder.
- After changing the mod's files. Toolcenter doesn't compile such changes until the mod is synced. Compile in Toolcenter afterwards.

[watch](Command-Watch) runs it when it starts and every time the mod's files change. [add level](Command-Add) runs it too.

### sources.txt

A mod needs `sources.txt` to use the game's units, textures and so on, because the compiler only sees the mod's own folder. The files are taken from the Modding Tools Content.

vmb looks for paths in quotes, like `"units/props/barrel_01"`, in the mod's `.lua` files and in its levels, units, materials and other asset files. It lists the game's files with those paths and the files they use in turn.

A path ending with `*`, like `"units/props/inn/*"`, lists every file in that folder.

Folders whose names start with a dot and the mod's `ignored_dirs` aren't searched.

To change what gets listed, add a `resolve` section to the mod's `config.json`:

    "resolve": {
        "ignore": ["units/beings/enemies/**"],
        "include": ["units/props/barrel_01"]
    }

- `ignore` - files to leave out, along with everything they use. Use it for files the mod loads from the game's packages.
- `include` - files to add even though nothing uses them, e.g. a path the mod's Lua builds at runtime.

Paths can be given with or without extension. `*` matches any part of a name, `**` any number of folders.

### The levels package

A mod with levels in `config.json` gets `levels.package`. Sync deletes it once the mod has none. It lists every `.level` under `levels/<mod_name>` and their tomes. This includes levels the mod spawns from its scripts.

The mod's own package loads when the game starts. The levels package loads only with one of the mod's levels. Custom Missions Support loads it after the game's packages for the level. So the mod's own package doesn't list levels or tomes. It keeps the levels' Lua files and pictures, which the game needs before a level loads.

By default, the levels package brings everything the levels use. That includes copies of the game's resources the game already has loaded.

Set `"externalize_dependencies": true` in the mod's `config.json` to leave those out. Sync then lists everything the levels use in `levels.package`. It leaves out what's in these packages, which are loaded when the levels load:

- The packages the game always has loaded.
- The game packages that every level lists in `packages` in `config.json`.
- The mod's own package.

A level's `packages` in `config.json` load with it, on top of the ones in its `level_settings.lua`:

    "levels": {
        "my_level": {
            "packages": ["resource_packages/levels/inn"]
        }
    }

Sync doesn't read the level's Lua files. A package listed only in `level_settings.lua` still loads, but sync doesn't leave out what it has.

Only what's listed goes in the bundle. This can make the mod much smaller. [info](Command-Info) shows the game packages that have the most of what's left.

Run sync and build again after each game update. Until then, the mod can crash the game, because a game package may have changed.

Whatever the mod's own package lists stays out of `levels.package`. Use it when the levels package gets something wrong:

- To keep a level out of the levels package, list it and its tome in the mod's own package. Do this for a level that isn't played through Custom Missions, since the levels package only loads with the mod's Custom Missions levels.
- If the game crashes with "Resource not loaded" for a resource the levels use, list that resource in the mod's own package. It then loads when the game starts, with everything it uses.

### Parameters

`--externalize` - externalize the levels' dependencies for this run, whatever `config.json` says.

`--no-externalize` - don't externalize them for this run.

### Notes

- To look in other folders besides the Content, add them to `source_dirs` in .vmbrc.
- If the Modding Tools Content isn't installed, only `source_dirs` are searched, and the levels aren't set up in the Content. Files already in `sources.txt` that can't be found there stay listed. `externalize_dependencies` needs the Content.

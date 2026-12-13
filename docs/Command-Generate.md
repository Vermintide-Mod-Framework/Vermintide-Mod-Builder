Write the files vmb keeps in all or specified mods, and set up their levels in the Modding Tools Content.

    vmb generate [<mod_name1> <mod_name2>...] [--externalize] [--no-externalize]

### Description

Generate writes these files in each mod. If no mod name is specified, it writes them for all mods.

- `sources.txt` - the game's files the mod uses, with `bundle` on. [build](Command-Build) compiles them along with the mod.
- `scripts/mods/<mod_name>/levels.lua` - adds the mod's levels to Custom Missions Support.
- `resource_packages/<mod_name>/levels.package` - the mod's levels. See The levels package below.

Don't edit these files. Generate replaces them.

For a mod with levels, generate also sets them up for the level editor and Toolcenter again, the way [add](Command-Add) did. It doesn't make the links to the mod's folders, which [link](Command-Link) does.

Run it:

- When the mod starts using something new from the game.
- After the level editor makes a level's `world.tome`.
- After reinstalling or updating the Modding Tools Content.

[watch](Command-Watch) runs it when it starts and every time the mod's files change. [add level](Command-Add) runs it too.

### sources.txt

A mod needs `sources.txt` to bundle the game's units, textures and so on that it uses, because the compiler only sees the mod's own folder. The files are taken from the Modding Tools Content.

Set `"bundle": true` in the `dependencies` section of the mod's `config.json` to have generate write it. [add level](Command-Add) turns it on, since a level uses the game's skydome and environment. A mod that uses the game's files from the game's own packages, like a script mod, leaves it off.

vmb looks for paths in quotes, like `"units/props/barrel_01"`, in the mod's `.lua` files and in its levels, units, materials and other asset files. It lists the game's files with those paths and the files they use in turn.

A path ending with `*`, like `"units/props/inn/*"`, lists every file in that folder.

Folders whose names start with a dot and the mod's `ignored_dirs` aren't searched.

To change what gets listed, set these in the `dependencies` section of the mod's `config.json`:

    "dependencies": {
        "include": ["units/props/barrel_01"],
        "exclude": ["units/beings/enemies/**"]
    }

- `include` - extra entries, for files nothing names, e.g. a path the mod's Lua builds at runtime. Generate stops on a name that matches nothing.
- `exclude` - entries to keep out, along with everything they use. Use it for files the mod loads from the game's packages.

Paths can be given with or without extension. `*` matches any part of a name, `**` any number of folders.

### The levels package

A mod with levels in `config.json` gets `levels.package`. Generate deletes it once the mod has none. It lists every `.level` under `levels/<mod_name>` and their tomes. This includes levels the mod spawns from its scripts.

It also lists the sound banks the levels play. A level names a sound's event, like `"Play_ambience_magnus_exterior_blend"`, not its bank. Generate looks the event up in the banks' `.wwise_metadata` files, the game's and the mod's own.

The mod's own package loads when the game starts. The levels package loads only with one of the mod's levels. Custom Missions Support loads it after the game's packages for the level. So the mod's own package doesn't list levels or tomes. It keeps the levels' Lua files and pictures, which the game needs before a level loads.

By default, the levels package brings everything the levels use. That includes copies of the game's resources the game already has loaded.

Set `"externalize": true` in the `dependencies` section of the mod's `config.json` to leave those out. Generate then lists everything the levels use in `levels.package`. It leaves out what's in these packages, which are loaded when the levels load:

- The packages the game always has loaded.
- The game packages in `packages` in the `dependencies` section.
- The mod's own package.

`packages` in the `dependencies` section loads with any of the mod's levels, on top of their own packages:

    "dependencies": {
        "packages": ["resource_packages/levels/inn"]
    }

Generate doesn't read the levels' Lua files. A package listed only in a `level_settings.lua` still loads, but generate doesn't leave out what it has.

Only what's listed goes in the bundle. This can make the mod much smaller. [info](Command-Info) shows the game packages that have the most of what's left.

Run generate and build again after each game update. Until then, the mod can crash the game, because a game package may have changed.

### When the levels package gets it wrong

The mod's own package loads when the game starts. The levels package loads later, with the levels.

- **To load something when the game starts**, list it in the mod's own package. Generate leaves it out of `levels.package`. Do this for a level that isn't played through Custom Missions, and for a sound bank the mod plays outside its levels.
- **To load something with the levels that generate can't find**, like a unit or a sound bank the mod's scripts use during a level, list it in `include_with_levels` in the `dependencies` section. Generate adds it to `levels.package` and follows what it uses:

      "dependencies": {
          "include_with_levels": ["units/props/barrel_01", "wwise/level_magnus_tower"]
      }

- **If the game crashes with "Resource not loaded"** for a resource the levels use, add it to `include_with_levels`. With `externalize`, generate lists it even if one of the loaded packages has it. What it uses is still left out when it's loaded, so add those too if the game names one of them next.
- **To leave out something the game loads anyway**, add it to `exclude` in the `dependencies` section.
- **To load a whole game package with the levels**, add it to `packages`.
- **To bundle everything the levels use**, turn off `externalize`, or run generate with `--no-externalize`.

### Parameters

`--externalize` - externalize the levels' dependencies for this run, whatever `config.json` says.

`--no-externalize` - don't externalize them for this run.

### Notes

- To look in other folders besides the Content, add them to `source_dirs` in .vmbrc.
- If the Modding Tools Content isn't installed, only `source_dirs` are searched, and the levels aren't set up in the Content. Files already in `sources.txt` that can't be found there stay listed. `externalize` needs the Content.

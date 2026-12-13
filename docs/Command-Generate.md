Write the files vmb keeps in all or specified mods, and set up their levels in the Modding Tools Content.

    vmb generate [<mod_name1> <mod_name2>...] [--externalize] [--no-externalize]

### Description

Generate the files vmb keeps in the mod and, for a mod with levels, in the Modding Tools Content. If no mod name is specified, files will be generated for all mods.

In the mod's folder:

- `sources.txt` - the game's files the mod uses. [build](Command-Build) compiles them along with the mod.
- `scripts/mods/<mod_name>/levels.lua` - adds the mod's levels to Custom Missions Support.
- `resource_packages/<mod_name>/levels.package` - the mod's levels and the resources used in them.

In the Modding Tools Content, so the levels can be opened in the level editor and run from Toolcenter:

- `resource_packages/levels/<mod_name>/<level_name>.package` - the level's package.
- `scripts/settings/terror_events/terror_events_<level_name>.lua` - the level's terror events.
- `scripts/settings/dlcs/vmb/` and `resource_packages/dlcs/vmb.package` - vmb's own files, which add the levels of all mods to the game.
- `scripts/settings/dlc_settings.lua` and `resource_packages/boot_assets.package` - the game's own files. An entry that loads vmb's files is added to each.
- `editor_requires.lua` - made if it's missing. The level editor's Path Generator fails without it.

Run it:

- When the mod starts using something new from the game.
- After the level editor creates new files in the mod's folder.
- After reinstalling or updating the Modding Tools Content.

[watch](Command-Watch) runs it when it starts and every time the mod's files change. [add level](Command-Add) runs it too.

### sources.txt

A mod needs `sources.txt` to bundle the game's units, textures and so on that it uses, because the compiler only sees the mod's own folder. The files are taken from the Modding Tools Content.

`sources.txt` is only written when `bundle` is set to `true` in the `dependencies` section of the mod's `config.json`. [add level](Command-Add) turns `bundle` on, since levels use the game's files. A mod that only has scripts doesn't need `bundle` on, since scripts don't use the Content.

vmb looks for paths in quotes, like `"units/props/barrel_01"`, in the mod's `.lua` files and in its levels, units, materials and other asset files. It lists the game's files with those paths and the files they use in turn.

A path ending with `*`, like `"units/props/inn/*"`, lists every file in that folder.

Folders whose names start with a dot and the mod's `ignored_dirs` aren't searched.

To change what gets listed, set these in the `dependencies` section of the mod's `config.json`:

    "dependencies": {
        "include": ["units/props/barrel_01"],
        "exclude": ["units/beings/enemies/**"]
    }

- `include` - extra entries, for files nothing names, e.g. a path the mod's Lua builds at runtime.
- `exclude` - entries to keep out, along with everything they use. Use it for files the mod loads from the game's packages.

Paths can be given with or without extension. `*` matches any part of a name, `**` any number of folders.

### levels.package

A mod with levels has two packages in `resource_packages/<mod_name>`:

- `<mod_name>.package` - the mod's own package. Edited by hand. Loads when the game starts.
- `levels.package` - written by vmb. Loads when one of the mod's levels starts. Contains every level in `levels/<mod_name>` and the units, textures, sounds and other files the levels use.

#### Making the mod smaller

By default, every game resource the levels use is copied into the mod, including resources the game already has loaded. To stop copying those, set `externalize` to `true` in the `dependencies` section of the mod's `config.json`. Resources from these packages are then not copied:

- The packages the game always has loaded.
- The game packages in `packages` in the `dependencies` section.
- The mod's own package.

If the levels use resources from a game package that isn't always loaded, add that package to `packages`. The game then loads the package together with the mod's levels:

    "dependencies": {
        "packages": ["resource_packages/levels/inn"]
    }

#### Changing the contents of levels.package

- **To load something when the game starts**, list it in the mod's own package. Do this for a level that isn't played through Custom Missions, and for a sound bank the mod plays outside its levels.
- **To load something with the levels that vmb can't find**, like a unit or a sound bank the mod's scripts use during a level, list it in `include_with_levels` in the `dependencies` section:

      "dependencies": {
          "include_with_levels": ["units/props/barrel_01", "wwise/level_magnus_tower"]
      }

- **If the game crashes with "Resource not loaded"** for a resource the levels use, add it to `include_with_levels`.
- **To leave out something the game loads anyway**, add it to `exclude`.
- **To bundle everything the levels use**, turn off `externalize`.

### Parameters

`--externalize` - doesn't copy resources the game already has loaded into the mod. You can also enable this by setting `externalize` in the mod's `config.json` to `true`.

`--no-externalize` - copies every resource the levels use into the mod, even if `externalize` is set in the mod's `config.json`.

### Notes

- Don't edit the files in the mod's folder listed above. They are rewritten every time.
- With `externalize`, run `generate` and `build` again after each game update. Until then, the mod can crash the game, because a game package may have changed.
- With `externalize`, [info](Command-Info) shows which game packages contain the most of the resources that are still copied into the mod.
- A game package listed only in a level's `level_settings.lua` is loaded, but the package's resources are still copied into the mod. List the package in `packages` as well.
- To look in other folders besides the Content, add them to `source_dirs` in .vmbrc.
- If the Modding Tools Content isn't installed, only `source_dirs` are searched, and the levels aren't set up in the Content. Files already in `sources.txt` that can't be found there stay listed. `externalize` needs the Content.

List the game's files used by all or specified mods.

    vmb resolve [<mod_name1> <mod_name2>...]

### Description

Find the game's files the mod uses and list them in `sources.txt` in the mod's folder. [build](Command-Build) then compiles them along with the mod. If no mod name is specified, all mods will be resolved.

A mod needs this to use the game's units, textures and so on, because the compiler only sees the mod's own folder. The files are taken from the Modding Tools Content.

Run it again when the mod starts using something new. [add level](Command-Add) runs it for you.

### What gets listed

vmb looks for paths in quotes, like `"units/props/barrel_01"`, in the mod's `.lua` files and in its levels, units, materials and other asset files. It lists the game's files with those paths and the files they use in turn.

A path ending with `*`, like `"units/props/inn/*"`, lists every file in that folder.

Folders whose names start with a dot and the mod's `ignored_dirs` aren't searched.

### Settings

To change what gets listed, add a `resolve` section to the mod's `config.json`:

    "resolve": {
        "ignore": ["units/beings/enemies/**"],
        "include": ["units/props/barrel_01"]
    }

- `ignore` - files to leave out, along with everything they use. Use it for files the mod loads from the game's packages.
- `include` - files to add even though nothing uses them, e.g. a path the mod's Lua builds at runtime.

Paths can be given with or without extension. `*` matches any part of a name, `**` any number of folders.

### Notes

- To look in other folders besides the Content, add them to `source_dirs` in .vmbrc.
- If the Modding Tools Content isn't installed, only `source_dirs` are searched. Files already in `sources.txt` that can't be found there stay listed.

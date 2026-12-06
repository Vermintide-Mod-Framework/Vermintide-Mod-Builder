List the game's files used by all or specified mods.

    vmb resolve [<mod_name1> <mod_name2>...]

### Description

The compiler only sees the mod's folder and the `core` folder of the Modding Tools. To use the game's units, textures and so on, the mod has to take them from the Modding Tools Content.

Find the game's resources the mod uses in the Modding Tools Content, including everything they reference, and list them in `sources.txt` in the mod's folder. Run it again when the mod starts using something new.

It looks for resource paths in double or single quotes, whatever their case. It only reads the engine's source files that name resources, such as `.unit`, `.material`, `.level` and `.flow`, and the mod's `.lua`. Other files, like scripts and notes in the mod, aren't read. A wildcard like `"units/props/inn/*"` takes every resource in that folder. Folders whose names start with a dot and the mod's `ignored_dirs` aren't scanned.

[build](Command-Build) copies the mod and the listed files to the temp folder and builds from there.

### Settings

The `resolve` section of the mod's `config.json`:

    "resolve": {
        "ignore": ["units/beings/enemies/**"],
        "include": ["units/props/barrel_01"]
    }

- `ignore` - files to leave out, along with everything they reference. Use it for resources the mod loads from the game's packages.
- `include` - files to add even though nothing references them, e.g. a path the mod's Lua builds at runtime.

Paths can be given with or without extension. `*` matches any part of a name, `**` any number of folders.

To look in other folders besides the Content, add them to `source_dirs` in .vmbrc.

Without the Content, it only looks in `source_dirs`. Files already in `sources.txt` that it can't find there stay listed.

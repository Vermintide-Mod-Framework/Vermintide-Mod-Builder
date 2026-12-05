List the files a mod uses from the game.

    vmb resolve [<mod_name1> <mod_name2>...]

### Description

A mod can only use resources the compiler can find: its own folder and the SDK's `core` folder. To use the game's resources too, such as its units, it takes them from the Modding Tools Content, which vmb finds through Steam.

`vmb resolve` finds the files the mod uses there: it follows the resource paths the mod's files refer to, and the paths those files refer to in turn. It lists them in `sources.txt` in the mod's folder, one per line, so you can see what the mod takes from the game and commit it with the mod. Run it again whenever the mod starts using something new. If no mod name is specified, it runs for all mods.

The mod's own files are never listed, even where the Content links to them, as it does to a mod's levels: the build takes them from the mod's folder. The game's Lua and packages are never taken, and its `global.script_flow_nodes` always is: the compiler only reads top-level files from its source folder, and the game's units' flow needs the game's flow nodes.

[build](Command-Build) then copies the mod and the files in its `sources.txt` to `source` in the mod's temp folder, and compiles from there. A mod without a `sources.txt` builds from its own folder.

### Settings

The `resolve` section of the mod's `config.json` changes what is taken:

    "resolve": {
        "ignore": ["units/beings/enemies/**"],
        "include": ["units/props/barrel_01"]
    }

- `ignore`: game files that aren't taken, nor anything they refer to, such as resources the mod uses from the game's own packages while it runs
- `include`: game files that are taken, with what they refer to, even though none of the mod's files names them, such as a resource whose path the mod's Lua puts together

Each entry is a resource path, with or without the file's extension. `*` stands for any part of a folder or file name, and `**` for any number of folders. `ignore` wins over `include`.

To take resources from other folders too, list them in `source_dirs` in .vmbrc: the folders that resource paths start from, like the Content's `content` folder.

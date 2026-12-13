Automatically build all or specified mods from current directory on changes.

    vmb watch [<mod_name1> <mod_name2>...] [--ignore-errors] [--verbose] [--clean] [--id <item_id>]
                                           [--no-workshop] [--source] [--core]
                                           [--externalize] [--no-externalize] [--no-generate] [--no-build]
                                           [--no-initial-generate] [--no-initial-build]

### Description

Every time one of a mod's files changes, make the mod's links in the Modding Tools Content again, so Toolcenter compiles a level saved in the editor. Then run these actions on the mod, in this order:

- `generate` - [generate](Command-Generate)
- `build` - [build](Command-Build)

At start, the links are made and the actions are run once for each mod, to catch up on changes made while it wasn't running.

### Parameters

`--no-generate`, `--no-build` - skips an action. With both, only the links are made.

`--no-initial-generate`, `--no-initial-build` - skips an action at start. It still runs on changes.

`--externalize`, `--no-externalize` - see [generate](Command-Generate).

See **[build command](Command-Build)** for the rest.

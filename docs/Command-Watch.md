Automatically build all or specified mods from current directory on changes.

    vmb watch [<mod_name1> <mod_name2>...] [--ignore-errors] [--verbose] [--clean] [--id <item_id>]
                                           [--no-workshop] [--source] [--core]
                                           [--externalize] [--no-externalize] [--no-generate] [--no-build]
                                           [--no-initial-generate] [--no-initial-build]

### Description

Every time one of a mod's files changes, watch first makes the mod's links in the Modding Tools Content again, so Toolcenter compiles a level saved in the editor. That doesn't wait for generate and build, and it happens with `--no-generate` too.

Then it runs these actions on the mod, in this order:

- `generate` - [generate](Command-Generate)
- `build` - [build](Command-Build)

When it starts, it makes the links and runs the actions once for each mod, to catch up on changes made while it wasn't running. It also deletes the links nothing needs, as [link](Command-Link) does.

### Parameters

`--no-generate`, `--no-build` - skip an action. With both, watch only makes the links.

`--no-initial-generate`, `--no-initial-build` - skip an action when watch starts. It still runs on changes.

`--externalize`, `--no-externalize` - see [generate](Command-Generate).

See **[build command](Command-Build)** for the rest.

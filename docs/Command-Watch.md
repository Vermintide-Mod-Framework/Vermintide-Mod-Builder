Automatically build all or specified mods from current directory on changes.

    vmb watch [<mod_name1> <mod_name2>...] [--ignore-errors] [--verbose] [--clean] [--id <item_id>]
                                           [--no-workshop] [--source] [--core]
                                           [--externalize] [--no-externalize] [--no-sync] [--no-build]
                                           [--no-initial-sync] [--no-initial-build]

### Description

Every time one of a mod's files changes, watch first makes the mod's links in the Modding Tools Content again, so Toolcenter compiles a level saved in the editor. That doesn't wait for sync and build, and it happens with `--no-sync` too.

Then it runs these actions on the mod, in this order:

- `sync` - [sync](Command-Sync). This also makes Toolcenter compile levels saved in the editor.
- `build` - [build](Command-Build)

It also runs them once for each mod when it starts, to catch up on changes made while it wasn't running.

### Parameters

`--no-sync`, `--no-build` - skip an action.

`--no-initial-sync`, `--no-initial-build` - skip an action when watch starts. It still runs on changes.

`--externalize`, `--no-externalize` - see [sync](Command-Sync).

See **[build command](Command-Build)** for the rest.

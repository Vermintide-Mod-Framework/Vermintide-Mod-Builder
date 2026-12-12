Automatically build all or specified mods from current directory on changes.

    vmb watch [<mod_name1> <mod_name2>...] [--ignore-errors] [--verbose] [--clean] [--id <item_id>]
                                           [--no-workshop] [--source] [--core]
                                           [--actions <action1>,<action2>...]
                                           [--externalize] [--no-externalize] [--no-sync] [--no-build]

### Description

Run these actions on a mod every time one of its files changes, in this order:

- `sync` - [sync](Command-Sync). This also makes Toolcenter compile levels saved in the editor.
- `build` - [build](Command-Build)

It also runs them once for each mod when it starts, to catch up on changes made while it wasn't running.

### Parameters

`--actions <action1>,<action2>...` - run these actions instead of the ones in `watch_actions` in [.vmbrc](Configuration).

`--no-sync`, `--no-build` - skip an action.

`--externalize`, `--no-externalize` - see [sync](Command-Sync).

See **[build command](Command-Build)** for the rest.

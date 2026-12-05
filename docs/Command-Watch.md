Automatically build all or specified mods from current directory on changes.

    vmb watch [<mod_name1> <mod_name2>...] [--ignore-errors] [--verbose] [--clean] [--id <item_id>]
                                           [--no-workshop] [--source] [--core]
                                           [--actions <action1>,<action2>...]
                                           [--no-sync] [--no-resolve] [--no-build] [--no-refresh]

### Description

Run these actions on a mod every time one of its files changes, in this order:

- `sync` - [sync](Command-Sync), if the mod has levels
- `resolve` - [resolve](Command-Resolve), if the mod has `sources.txt`
- `build` - [build](Command-Build)
- `refresh` - [refresh](Command-Refresh), so ToolCenter compiles levels saved in the editor

Set `watch_actions` in .vmbrc to choose which ones run.

When it starts, it runs `sync` and `refresh` once for each mod, to catch up on changes made while it wasn't running.

### Parameters

`--actions <action1>,<action2>...` - run these actions instead of the ones in `watch_actions`.

`--no-sync`, `--no-resolve`, `--no-build`, `--no-refresh` - skip an action.

See **[build command](Command-Build)** for the rest.

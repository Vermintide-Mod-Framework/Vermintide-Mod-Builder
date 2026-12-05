Automatically build all or specified mods from current directory, and set up their levels, on changes.

    vmb watch [<mod_name1> <mod_name2>...] [--ignore-errors] [--verbose] [--clean] [--id <item_id>]
                                           [--no-workshop] [--source]
                                           [--no-sync] [--no-resolve] [--no-build] [--no-refresh]

### Description

Runs actions on a mod every time a change is detected in one of its files. By default it runs all of them, always in this order:

- `sync`: [sync](Command-Sync), for a mod with levels in its `config.json`
- `resolve`: [resolve](Command-Resolve), for a mod that has a `sources.txt`
- `build`: [build](Command-Build)
- `refresh`: [refresh](Command-Refresh), for the links the Content already has to the mod. With it, a level saved in the editor is compiled when you play it from ToolCenter.

If an action fails, the ones after it don't run for that change. Changes made while the actions run start one more run after them.

`watch_actions` in .vmbrc picks which of them run; the order they're listed in doesn't matter.

### Parameters

`--no-sync`, `--no-resolve`, `--no-build` and `--no-refresh` turn one action off for a run, such as `vmb watch my_mod --no-build`.

For the others, see [build](Command-Build).

### Notes

Files the level editor writes for itself, such as `.level.backup` and `.umbrascene` files and the navigation generator's files, don't start the actions.

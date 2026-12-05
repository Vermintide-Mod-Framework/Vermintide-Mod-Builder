A Windows CLI program created to ease the ever-growing pain of creating, building and uploading mods for Vermintide 2, and making levels for them. Vermintide 1 mods are made with [vmb 1.8](https://github.com/Vermintide-Mod-Framework/Vermintide-Mod-Builder/releases/tag/1.8.4).

    vmb <command> [command-specific params] [-f <mods_folder>] [--cfg <path_to_item_cfg>] [--dot]
                                            [--rc <config_folder>] [--reset] [--use-fallback] [--cwd] [--debug]

`vmb help <command>` prints the page of a command, and `vmb help <page>` any other page, such as `vmb help configuration`.

### Commands

- [config](Command-Config) - view and change configuration in .vmbrc
- [create](Command-Create) - create a mod from template
- [publish](Command-Publish) - publish an existing mod to Steam Workshop
- [upload](Command-Upload) - upload a new version of a mod to Steam Workshop
- [open](Command-Open) - open the workshop page of a mod
- [build](Command-Build) - build all or specified mods
- [watch](Command-Watch) - build all or specified mods, and set up their levels, on changes
- [info](Command-Info) - show information about all or some mods
- [resolve](Command-Resolve) - list the game's files a mod uses
- [add](Command-Add) - add a level to a mod
- [remove](Command-Remove) - remove a level from a mod
- [sync](Command-Sync) - set up a mod's levels in the Modding Tools Content again
- [refresh](Command-Refresh) - make ToolCenter compile changes to a mod's levels

### Parameters

`-f <mods_folder>` or `--folder <mods_folder>` - temporarily sets current mods folder. This path can be relative or absolute. If the path isn't absolute, it will be relative to the current working directory. The path must already exist. To use current working directory put `.` as the path.

`--cfg <path_to_item_cfg>` - path to .cfg file that stores information about a mod. Must be specified without extension. Can be relative or absolute. If not set to absolute, it will be relative to each mod's directory. However, the specified file should be in the root directory of its mod, otherwise it will not be possible to upload the mod. See [relative paths clarification](Relative-paths-clarification). Defaults to `itemV2`.

`--dot` or `--include-dot-files` - doesn't skip mods, files and folders whose names start with a dot. You can also set `include_dot_files` in .vmbrc.

`--rc <config_folder>` - folder with .vmbrc. Can be relative or absolute. If not set to absolute, it will be relative to the current working directory. See [relative paths clarification](Relative-paths-clarification).

`--reset` - resets .vmbrc before executing the command.

`--use-fallback` - uses fallback paths instead of looking them up in the registry. Can speed up building/uploading. You can also permanently set this in .vmbrc.

`--cwd` - forces all paths which are relative to the executable's directory to be relative to the current working directory instead. See [relative paths clarification](Relative-paths-clarification).

`--debug` - prints stack trace with errors/warnings.

`--version` - prints the version of vmb.

`-h` or `--help` - prints the page of the command, such as `vmb build --help`.

### Other pages

- [Configuration](Configuration)
- [Mod Templates](Mod-Templates)
- [Relative paths clarification](Relative-paths-clarification)

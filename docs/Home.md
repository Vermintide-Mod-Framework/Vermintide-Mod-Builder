A Windows CLI program created to ease the ever-growing pain of creating, building and uploading mods for Vermintide 2, and making levels for them. Vermintide 1 mods are made with [vmb 1.9.1](https://github.com/Vermintide-Mod-Framework/Vermintide-Mod-Builder/releases/tag/1.9.1).

    vmb <command> [command-specific params] [-f <mods_folder>] [--cfg <path_to_item_cfg>] [--dot]
                                            [--rc <config_folder>] [--reset] [--use-fallback] [--cwd] [--debug]

`vmb help <command>` prints a command's page.

### Commands

- [config](Command-Config) - view and change configuration in .vmbrc
- [create](Command-Create) - create a mod from template
- [publish](Command-Publish) - publish an existing mod to Steam Workshop
- [upload](Command-Upload) - upload a new version of a mod to Steam Workshop
- [open](Command-Open) - open the workshop page of a mod
- [build](Command-Build) - build all or specified mods
- [watch](Command-Watch) - automatically build all or specified mods on changes
- [info](Command-Info) - show information about all or some mods
- [resolve](Command-Resolve) - list the game's files a mod uses
- [add](Command-Add) - add a level or a sound bank to a mod
- [update](Command-Update) - export a mod's sound banks again
- [remove](Command-Remove) - remove a level or a sound bank from a mod
- [sync](Command-Sync) - set up a mod's levels in the Modding Tools Content again
- [self-update](Command-Self-update) - update vmb to the newest release

### How Things Fit Together

vmb builds your mod with the Modding Tools and uploads it to the Steam Workshop. The game loads the Workshop mods you're subscribed to and have turned on in the launcher.

Most mods are made for Vermintide Mod Framework (VMF), which has to be first in the mod list. Mods with levels also need Custom Missions Support after it. It puts their levels on the map.

The Modding Tools Content has the game's own files. A mod needs it to use the game's assets or to make levels. The level editor and ToolCenter only work inside the Content, so vmb links your mod's levels into it. ToolCenter runs the game without mods, so vmb sets the levels up there itself.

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

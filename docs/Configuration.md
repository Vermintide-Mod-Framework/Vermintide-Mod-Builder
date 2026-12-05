The program reads configuration file .vmbrc every time it starts. Some of these options can be temporarily overwritten with command line parameters. Below are the options and their default values.

- **`"mods_dir": "mods"`** - folder in which mods are going to be searched for. This path can be relative or absolute. If the path isn't absolute, it will be relative to the current working directory. The path must already exist. To use current working directory put `.` as the path.
- `"temp_dir": ""` - folder where temporary files will be placed during the build process. Leaving it empty will default to `<mods_dir>/.temp`. If not set to an absolute path, it will be relative to the current working directory, just like `mods_dir`. Unlike `mods_dir`, this path doesn't have to exist prior to running the program.
- `"game_id": "552500"`, `"tools_id": "866060"` and `"content_id": "2448250"` - Steam app IDs of Vermintide 2, the Vermintide 2 SDK and the Modding Tools Content.
- `"fallback_tools_dir": "C:/Program Files (x86)/Steam/steamapps/common/Vermintide 2 Modding Tools/"` - this path will be used as a fallback for the Vermintide 2 SDK folder if the program fails to find it through Steam.
- `"fallback_content_dir": "C:/Program Files (x86)/Steam/steamapps/common/Vermintide 2 Modding Tools Content/"` - the same for the Modding Tools Content.
- `"fallback_steamapps_dir": "C:/Program Files (x86)/Steam/steamapps/"` - the same for the SteamApps folder.
- **`"use_fallback": false`** - set to `true` to use fallback paths instead of looking them up in the registry. Can speed up building/uploading.
- `"copy_source_code": false` - set to `true` to always copy the source code of mods when building them. See [build](Command-Build).
- `"template_dir": ".template-vmf"`, `"template_preview_image": "item_preview.png"`, `"template_core_files": [ "core/**" ]` - see [Mod Templates](Mod-Templates).
- `"include_dot_files": false` - set to `true` to not skip mods, files and folders whose names start with a dot.
- `"ignored_dirs": []` - folders in `<mods_dir>` that will be ignored when building/watching all mods.
- `"ignored_dirs_per_mod": []` - folders in each mod that will be ignored when watching a mod or copying its source code.
- `"source_dirs": []` - folders besides the Modding Tools Content that [resolve](Command-Resolve) takes the game's files from.
- `"watch_actions": [ "sync", "resolve", "build", "refresh" ]` - what [watch](Command-Watch) does when a mod changes.
- `"ignore_build_errors": false` - set to `true` to ignore Stingray executable errors during the build process.

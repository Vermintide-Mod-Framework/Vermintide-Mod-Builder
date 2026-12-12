The program reads configuration file .vmbrc every time it starts. Some of these options can be temporarily overwritten with command line parameters. Below are the options and their default values.

- **`"mods_dir": "mods"`** - folder in which mods are going to be searched for. This path can be relative or absolute. If the path isn't absolute, it will be relative to the current working directory. The path must already exist. To use current working directory put `.` as the path.
- `"temp_dir": ""` - folder where temporary files will be placed during the build process. Leaving it empty will default to `<mods_dir>/.temp`. If not set to an absolute path, it will be relative to the current working directory, just like `mods_dir`. Unlike `mods_dir`, this path doesn't have to exist prior to running the program.
- `"game_id": "552500"`, `"tools_id": "866060"`, `"content_id": "2448250"` - Steam app IDs of Vermintide 2, the Modding Tools and the Modding Tools Content.
- `"fallback_tools_dir"`, `"fallback_content_dir"`, `"fallback_steamapps_dir"` - used as a fallback for the Modding Tools, Modding Tools Content and SteamApps folders if the program fails to find them.
- **`"use_fallback": false`** - set to `true` to use fallback paths instead of looking them up in the registry. Can speed up building/uploading.
- `"copy_source_code": false` - set to `true` to always copy the source code of mods when building them. See [build](Command-Build).
- `"template_dir": ".template-vmf"`, `"template_preview_image": "item_preview.png"`, `"template_core_files": [ "core/**" ]` - see [Mod Templates](Mod-Templates).
- `"include_dot_files": false` - set to `true` to not skip mods, files and folders whose names start with a dot.
- `"ignored_dirs": []` - folders in `<mods_dir>` that will be ignored when building/watching all mods.
- `"source_dirs": []` - extra folders for [generate](Command-Generate) to look in.
- `"ignore_build_errors": false` - set to `true` to ignore compiler errors during the build process.

### A mod's config.json

Each mod has its own settings in `config.json` in its folder.

- `"levels": {}` - the mod's levels. See [add](Command-Add).
- `"soundbanks": {}` - the mod's sound banks, each with its `.bnk` file relative to the mod's folder. See [add](Command-Add).
- `"generate": {}` - what [generate](Command-Generate) puts in `sources.txt` and `levels.package`:
  - `"include": []` - game files the mod uses that nothing names.
  - `"ignore": []` - game files to leave out, along with what they use.
  - `"packages": []` - game packages to load with the mod's levels.
  - `"levels_package": []` - resources to load with the mod's levels that generate can't find.
  - `"externalize_dependencies": false` - set to `true` to leave the game's loaded resources out of the levels package. It needs `bundle_dependencies`.
  - `"bundle_dependencies": false` - set to `true` to write `sources.txt`, so the game files the mod uses are bundled with it.
- `"ignored_dirs": []` - folders in the mod that [build](Command-Build), [watch](Command-Watch) and [generate](Command-Generate) skip.
- `"root_packages"` - the packages the compiler builds, along with what they use, like `["resource_packages/my_mod/my_mod"]`. `false` builds every package, including the core packages of the Modding Tools. Without it, the roots are the mod's own `.package` files. vmb writes them to `bundle_stripping.sjson` when it builds, so a `bundle_stripping.sjson` in the mod is ignored.

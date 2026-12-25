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
- `"soundbanks": {}` - the mod's sound banks, each with the `.bnk` file vmb exported it from, relative to the mod's folder. See [add](Command-Add).
- `"links": {}` - folders at the top of the Modding Tools Content, like `"units": {}`. For each one, vmb makes a link `<folder>/<mod_name>` in the Content that leads to the same folder in the mod. See [add](Command-Add).
- `"dependencies": {}` - the game files the mod uses. See [generate](Command-Generate).
  - `"bundle": false` - set to `true` to write `sources.txt`, so the game files the mod uses are bundled with it.
  - `"externalize": true` - leaves the game's loaded resources out of the levels package. Set it to `false` to bundle them too.
  - `"include": []` - extra entries for `sources.txt`.
  - `"include_with_levels": []` - extra entries for the levels package.
  - `"exclude": []` - entries to keep out of `sources.txt`, along with what they use.
  - `"packages": []` - game packages to load with the mod's levels.
- `"ignored_dirs": []` - folders in the mod that [build](Command-Build), [watch](Command-Watch) and [generate](Command-Generate) skip.
- `"root_packages"` - only needed to build other packages than the mod's own `.package` files, which are built by default. Set it to a list like `["resource_packages/my_mod/my_mod"]` to build just those packages, or to `false` to build every package, including the core packages of the Modding Tools.

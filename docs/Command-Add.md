Add a level or a sound bank to a mod.

    vmb add level <mod_name> <level_name>
    vmb add soundbank <mod_name> [<bank_name>] [<file_path>]

### Description

#### level

Create a level in `levels/<mod_name>/<level_name>` and set it up in the Modding Tools Content so the level editor can work on it. The level is added to the game by the Custom Missions mod.

Level names can only have lower case letters, digits and `_`, and must start with a letter.

In the mod, this adds the level to `config.json`, creates the level's files, writes `scripts/mods/<mod_name>/levels.lua` (don't edit it) and adds the level to the mod's script, package and localization. Then it runs [resolve](Command-Resolve).

vmb adds the lines that load `levels.lua` under the script's `local mod = get_mod("<mod_name>")` line, and the level's texts before the localization file's last `}`. If the script has no such line, or something comes after that `}`, vmb leaves the file as it is and prints the lines to add yourself.

The level gets question mark pictures in its folder: `level_image.png` for the map, `small_level_image.png` for the lobby browser and `loading_screen.png`. Overwrite them with your own pictures of the same size. The `resources` folder in vmb's download has a mask for the map picture's shape, the black edge for the small picture and the dark bands for the loading screen.

In the Content, this links `levels/<mod_name>` (and `wwise/<mod_name>`, if the mod has it) to the mod's folder and registers the level, so you can play it from ToolCenter with `-auto-host-level <level_name>`. ToolCenter runs the game without mods, so vmb's files in the Content set the level up there. To add code for ToolCenter test runs, put a `toolcenter.lua` in the level's folder that returns a table of functions. After each step, vmb's files call the function of the same name, if there is one: `level_settings(settings)`, `conflict_directors()`, `statistics()` and `terror_events(events)`. It can't use the mod. It also adds `editor_requires.lua` if it's missing; without it the editor's Path Generator fails.

#### soundbank

Add a sound bank made in Wwise to the mod. `<file_path>` is the `.bnk` file Wwise generated. Make the bank in Wwise 2018.1, the version the game uses, and leave it in the folder Wwise generated it in: vmb also reads the files Wwise wrote next to it.

Without `<bank_name>`, the bank is named after the file. Bank names can only have lower case letters, digits and `_`, and must start with a letter.

This runs the SDK's Wwise exporter on the bank and fixes what the game can't load. It writes the bank's files to `wwise/<mod_name>` and lists the bank and its file in `config.json`. It also lists the bank in the mod's package. In the Content, it links `wwise/<mod_name>` to the mod's folder and lists the bank in the packages of the mod's levels, so ToolCenter test runs can play it.

Adding a bank that's already there replaces it. After changing banks in Wwise, export them again from the files in `config.json`:

- `vmb add soundbank <mod_name> <bank_name>` exports that bank again.
- `vmb add soundbank <mod_name>` exports every bank of the mod again.

A single argument ending with `.bnk` is a file, and anything else is a bank name.

### Notes

A new level has no occlusion culling tome. Once the level has geometry, compute occlusion culling in the level editor and run [sync](Command-Sync) to add the tome to the packages.

Add a level or a sound bank to a mod.

    vmb add level <mod_name> <level_name>
    vmb add soundbank <mod_name> <file_path>

### Description

#### level

Create a level in `levels/<mod_name>/<level_name>` and set it up in the Modding Tools Content so the level editor can work on it. The level is added to the game by the Custom Missions mod.

Level names can only have lower case letters, digits and `_`, and must start with a letter.

In the mod, this adds the level to `config.json`, creates the level's files, writes `scripts/mods/<mod_name>/levels.lua` (don't edit it) and adds the level to the mod's script, package and localization. Then it runs [resolve](Command-Resolve).

If vmb can't add to the mod's script or localization file, it leaves the file as it is and prints the lines to add yourself.

The level gets three question mark pictures in its folder: `level_image.png` for the map (168 by 168), `small_level_image.png` for the lobby browser (97 by 58) and `loading_screen.png` (1920 by 1080). To use your own, overwrite them with pictures of the same size. The `resources` folder next to vmb.exe helps with that. Use `level_image_mask.png` as a layer mask to cut the map picture to the game's octagon. Put `small_level_image_overlay.png` over the small picture to add the game's black edge, and `loading_screen_overlay.png` over the loading screen to add the game's dark bands where the loading text goes.

In the Content, this links `levels/<mod_name>` (and `wwise/<mod_name>`, if the mod has it) to the mod's folder and registers the level, so you can play it from ToolCenter with `-auto-host-level <level_name>`. ToolCenter runs the game without mods, so vmb's files in the Content set the level up there. To add code for ToolCenter test runs, put a `toolcenter.lua` in the level's folder that returns a table of functions. After each step, vmb's files call the function of the same name, if there is one: `level_settings(settings)`, `conflict_directors()`, `statistics()` and `terror_events(events)`. It can't use the mod. It also adds `editor_requires.lua` if it's missing. Without it, the editor's Path Generator fails with `loop or previous error loading module 'scripts/settings/dlcs/morris/morris_buff_settings'`. Restart the editor after it's added.

#### soundbank

Add a sound bank made in Wwise to the mod. `<file_path>` is the `.bnk` file Wwise generated. Make the bank in Wwise 2018.1, the version the game uses, and leave it in the folder Wwise generated it in: vmb also reads the files Wwise wrote next to it.

The bank is named after the file. Bank names can only have lower case letters, digits and `_`, and must start with a letter.

This runs the SDK's Wwise exporter on the bank and fixes what the game can't load. It writes the bank's files to `wwise/<mod_name>` and lists the bank and its file in `config.json`. It also lists the bank in the mod's package. In the Content, it links `wwise/<mod_name>` to the mod's folder and lists the bank in the packages of the mod's levels, so ToolCenter test runs can play it.

Adding a bank that's already there replaces it. After changing banks in Wwise, export them again with [update](Command-Update).

### Notes

Other types of assets (models, textures, materials, units, etc.) can be added through the Modding Tools directly.

A new level has no occlusion culling tome, since the editor can't compute one for an empty level. Once the level has geometry, compute occlusion culling in the level editor and run [sync](Command-Sync) to add the tome to the packages.

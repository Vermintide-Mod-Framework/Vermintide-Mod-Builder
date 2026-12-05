Add a level to a mod.

    vmb add level <mod_name> <level_name>

### Description

Create a level in `levels/<mod_name>/<level_name>` and set it up in the Modding Tools Content so the level editor can work on it. The level is added to the game by the Custom Missions mod.

Level names can only have lower case letters, digits and `_`, and must start with a letter.

In the mod, this adds the level to `config.json`, creates the level's files, writes `scripts/mods/<mod_name>/levels.lua` (don't edit it) and adds the level to the mod's script, package and localization. Then it runs [resolve](Command-Resolve).

In the Content, this links `levels/<mod_name>` (and `wwise/<mod_name>`, if the mod has it) to the mod's folder and registers the level, so you can play it from ToolCenter with `-auto-host-level <level_name>`. It also adds `editor_requires.lua` if it's missing; without it the editor's Path Generator fails.

### Notes

A new level has no occlusion culling tome. Once the level has geometry, compute occlusion culling in the level editor and run [sync](Command-Sync) to add the tome to the packages.

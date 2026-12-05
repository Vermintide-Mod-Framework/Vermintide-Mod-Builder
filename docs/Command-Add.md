Add a level to a mod.

    vmb add level <mod_name> <level_name>

### Description

The level editor only works in its project, the Modding Tools Content. `vmb add level` keeps the level in the mod and lets the editor work on it there. Levels are put on the game's map by the Custom Missions mod. The level's name is lower case letters, digits and `_`, starting with a letter.

In the mod:

- it lists the level in `config.json` in the mod's folder, vmb's list of the mod's levels
- it makes the level's folder, `levels/<mod_name>/<level_name>`: `world.level`, a level with the game's skydome and one of its environments, and `level.lua`, the level's definition for Custom Missions, which reads the level's `level_settings.lua`, `missions.lua` and `terror_events.lua`
- it writes `scripts/mods/<mod_name>/levels.lua`, which adds every level in `config.json` to the game. vmb writes this file again whenever it changes the levels, so don't edit it
- the first time, it adds a line that runs `levels.lua` to the mod's script, and for each level, the level to the mod's package and its name and an empty description to the mod's localization
- it runs [resolve](Command-Resolve) for the mod, so `sources.txt` lists the game's files the level uses, such as its skydome and environment, and the mod builds

All the other files are yours: vmb makes each once, when it's missing.

In the Content:

- it links the Content's `levels/<mod_name>` folder to the mod's, so the editor opens and saves the mod's own files, and anything else under that folder, such as the level's units, is in the Content too. If the mod has its own sound banks in `wwise/<mod_name>`, it links that folder too, since the game only loads banks from `wwise`
- it registers the level with the Content's `mod_tools` DLC, as `LevelSettings.<level_name>` with the level's `level_settings.lua`, so it can be played from ToolCenter with `-auto-host-level <level_name>`, and gives editor test runs the level's missions and terror events
- it adds `editor_requires.lua` to the Content if it doesn't have one. The level editor loads it on startup, and without it the editor's Path Generator fails with an error such as `loop or previous error loading module 'scripts/settings/dlcs/morris/morris_buff_settings'`. After it's added, compile in ToolCenter and restart the level editor
- it gives the level the game's level statistics in the `mod_tools` DLC, which the game reads when a level is won. In the game, the Custom Missions mod makes them, but no mods load in a game run from ToolCenter

### Notes

Every level needs an occlusion culling tome. The level editor can't compute one for an empty level, and a package that lists a missing tome won't build, so a new level has none. Once the level has geometry, compute occlusion culling in the editor and run [sync](Command-Sync): it lists `world.tome` in the mod's package and the Content's level package. Until then, it warns that the level has no tome.

To take a level out again, see [remove](Command-Remove).

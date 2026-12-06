Set up all or specified mods' levels in the Modding Tools Content again.

    vmb sync [<mod_name1> <mod_name2>...]

### Description

Rewrite `levels.lua` and add anything that's missing in the Content for the levels in `config.json`. Use it after reinstalling or updating the Content, or after moving the mod. Without mod names, it syncs every mod that has levels.

It also makes the Content's links to the mod again. Toolcenter doesn't notice changes made to the mod's files outside the editor until the links are made again. Compile in Toolcenter afterwards.

Also adds each level's occlusion culling tome to the packages once it's been computed.

Without the Content, it does nothing.

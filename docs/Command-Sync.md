Set up all or specified mods' levels in the Modding Tools Content again.

    vmb sync [<mod_name1> <mod_name2>...]

### Description

Set up the mods' levels for the level editor and Toolcenter again, the way [add](Command-Add) did. If no mod name is specified, all mods with levels will be synced.

Run it:

- After reinstalling or updating the Modding Tools Content.
- After moving the mod's folder.
- After changing the mod's files outside the level editor. Toolcenter doesn't notice such changes until the mod is synced. Compile in Toolcenter afterwards.
- After computing a level's occlusion culling in the level editor.

### Notes

[watch](Command-Watch) runs it every time the mod's files change.

Does nothing if the Modding Tools Content isn't installed.

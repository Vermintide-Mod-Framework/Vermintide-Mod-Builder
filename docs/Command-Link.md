Make the links from the Modding Tools Content to all or specified mods' levels again.

    vmb link [<mod_name1> <mod_name2>...]

### Description

The Content links to each mod's `levels/<mod_name>` folder, and to its `wwise/<mod_name>` folder if it has one. Link makes those links again. If no mod name is specified, all mods with levels are linked.

Link also deletes the links nothing needs. Those are the links of a mod with no levels, and links to a mod that's gone from the mods folder. The level editor crashes on a link to a folder that's gone. Links to anywhere else are left alone.

Run it:

- After moving a mod's folder or the folder of all your mods. The old links point at a folder that's gone, and the level editor crashes on them.
- After deleting a mod's folder.
- To make Toolcenter compile a level you saved in the editor, without running [watch](Command-Watch). Toolcenter only notices changes in a linked folder when the link is made again. Compile in Toolcenter afterwards.

[watch](Command-Watch) does the same every time a mod's files change. [add level](Command-Add) makes the links for a new level.

### Notes

- Only mods with levels in `config.json` are linked.
- Needs the Modding Tools Content.

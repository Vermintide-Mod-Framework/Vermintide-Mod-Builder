Make the links from the Modding Tools Content to all or specified mods' levels again.

    vmb link [<mod_name1> <mod_name2>...]

### Description

The Content links to each mod's `levels/<mod_name>` folder, and to its `wwise/<mod_name>` folder if it has one. Link makes those links again and does nothing else. If no mod name is specified, all mods with levels are linked.

Run it:

- After moving a mod's folder or the folder of all your mods. The old links point at a folder that's gone, and the level editor crashes on them.
- To make Toolcenter compile a level you saved in the editor, without running [watch](Command-Watch). Toolcenter only notices changes in a linked folder when the link is made again. Compile in Toolcenter afterwards.

[watch](Command-Watch) does the same every time a mod's files change, and [sync](Command-Sync) does it along with everything else.

### Notes

- Only mods with levels in `config.json` are linked.
- Needs the Modding Tools Content.

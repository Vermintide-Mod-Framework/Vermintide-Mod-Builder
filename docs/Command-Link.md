Make the links from the Modding Tools Content to all or specified mods' levels again.

    vmb link [<mod_name1> <mod_name2>...]

### Description

Make the links from the Modding Tools Content to each mod's `levels/<mod_name>` and `wwise/<mod_name>` folders again, and delete the links of mods that have no levels or are gone. If no mod name is specified, all mods with levels will be linked.

Run it:

- After moving or deleting a mod's folder, or moving the folder of all your mods. The level editor crashes on a link to a folder that's gone.
- To make Toolcenter compile a level you saved in the editor, if [watch](Command-Watch) isn't running. Compile in Toolcenter afterwards.

### Notes

- [watch](Command-Watch) runs it every time a mod's files change.
- Only mods with levels in `config.json` are linked.
- Needs the Modding Tools Content.

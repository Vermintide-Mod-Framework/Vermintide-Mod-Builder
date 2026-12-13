Link the levels of all or specified mods into the Modding Tools Content again.

    vmb link [<mod_name1> <mod_name2>...]

### Description

Link each mod's `levels/<mod_name>` and `wwise/<mod_name>` folders into the Modding Tools Content again. The links are needed to open the mod's levels in the level editor and to run them from Toolcenter. If no mod name is specified, all mods with levels will be linked.

Run it:

- After moving or deleting a mod's folder, or moving the folder of all your mods. The level editor crashes on a link to a folder that's gone.
- To make Toolcenter compile a level you saved in the editor, if [watch](Command-Watch) isn't running. Compile in Toolcenter afterwards.

### Notes

- [watch](Command-Watch) runs it every time a mod's files change.
- Only mods with levels in `config.json` are linked.
- The links of mods that have no levels or are gone are deleted.
- Needs the Modding Tools Content.

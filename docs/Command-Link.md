Link the levels and linked folders of all or specified mods into the Modding Tools Content again.

    vmb link [<mod_name1> <mod_name2>...]

### Description

Link each mod's `levels/<mod_name>` and `wwise/<mod_name>` folders, and the folders in its `links`, into the Modding Tools Content again. The links are needed to open the mod's levels and other files in Toolcenter's tools and to run the levels from Toolcenter. If no mod name is specified, all mods with levels or links will be linked.

Run it:

- After moving or deleting a mod's folder, or moving the folder of all your mods. The level editor crashes on a link to a folder that's gone.
- To make Toolcenter compile a level or another file you saved in Toolcenter, if [watch](Command-Watch) isn't running. Compile in Toolcenter afterwards.

### Notes

- [watch](Command-Watch) runs it every time a mod's files change.
- Only mods with levels or links in `config.json` are linked. A mod with sound banks and no levels keeps the `wwise/<mod_name>` link that [add](Command-Add) made.
- A link a mod no longer needs is deleted: `levels/<mod_name>` once the mod has no levels, and `wwise/<mod_name>` once it has no levels and no sound banks. So are those links of mods that are gone.
- The links of a mod's `links` are only deleted by [remove](Command-Remove). Remove them before you delete or move the mod's folder.
- Needs the Modding Tools Content.

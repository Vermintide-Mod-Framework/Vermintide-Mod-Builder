Remove a level, a sound bank or a linked folder from a mod.

    vmb remove {level|soundbank|link} <mod_name> <asset_name>

### Description

Undo [add](Command-Add) for the level or the sound bank with that name, or for the linked folder with that path.

### Notes

- A level's folder is kept. Delete it yourself if you don't need it.
- If vmb can't remove a level's texts from the mod's localization file, it says which ones to remove yourself.
- A sound bank's files are deleted, apart from ones another bank uses.
- A linked folder is kept in the mod. Only its link in the Content is deleted.

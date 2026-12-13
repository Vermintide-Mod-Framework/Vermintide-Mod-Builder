Remove a level or a sound bank from a mod.

    vmb remove {level|soundbank} <mod_name> <asset_name>

### Description

Undo [add](Command-Add) for the level or the sound bank with that name.

### Notes

- A level's folder is kept. Delete it yourself if you don't need it. Until then, the level stays in `levels.package`, which lists every level in the mod's levels folder.
- Removing a level runs [generate](Command-Generate) afterwards. It deletes `levels.package` once the mod has no levels left.
- If vmb can't remove a level's texts from the mod's localization file, it says which ones to remove yourself.
- A sound bank's files are deleted, apart from ones another bank uses.
- Once a mod has no levels left, its `levels/<mod_name>` link in the Content is deleted. Once it has no levels and no sound banks, its `wwise/<mod_name>` link is deleted too. Then the mod's folder can be deleted.

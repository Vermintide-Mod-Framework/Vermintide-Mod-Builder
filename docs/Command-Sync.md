Set up a mod's levels in the Modding Tools Content again.

    vmb sync <mod_name>

### Description

Writes `levels.lua` again and sets the Content up again for every level in the mod's `config.json`, as [add](Command-Add) does. It only adds what is missing in the Content.

Use it when the Content lost what `vmb add level` put there, as a reinstall, a file check or an update of the Content can do, or after moving the mod.

It also lists each level's `world.tome` in the mod's package and the Content's level package, once the level editor has computed occlusion culling for the level, and warns about levels that don't have one yet.

Show information about all or some mods in current folder.

    vmb info [<mod_name1> <mod_name2>...] [--show-cfg]

### Description

Show the full path to the mod's folder, whether the mod has been published, when it was last built, whether `itemV2.cfg` file is present, the mod's visibility, how many game files `sources.txt` lists, and the mod's levels.

For each level, it says whether it's set up in the Modding Tools Content, and if not, what's missing. Run [sync](Command-Sync) to fix it.

### Parameters

`--show-cfg` will also print the contents of the `itemV2.cfg` file.

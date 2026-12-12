Show information about all or some mods in current folder.

    vmb info [<mod_name1> <mod_name2>...] [--show-cfg]

### Description

Show the full path to the mod's folder, whether the mod has been published, when it was last built, whether `itemV2.cfg` file is present, the mod's visibility, how many game files `sources.txt` lists, and the mod's levels.

For each level, it lists anything missing in the Modding Tools Content. Run [sync](Command-Sync) to fix it.

For a mod with `externalize_dependencies`, it shows the game packages that have the most of what `levels.package` lists. See [sync](Command-Sync).

### Parameters

`--show-cfg` will also print the contents of the `itemV2.cfg` file.

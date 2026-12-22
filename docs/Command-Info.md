Show information about all or some mods in current folder.

    vmb info [<mod_name1> <mod_name2>...] [--show-cfg]

### Description

Show the full path to the mod's folder, whether the mod has been published, when it was last built, whether `itemV2.cfg` file is present, the mod's visibility, how many game files `sources.txt` lists, and the mod's levels.

For each level, it lists anything missing in the Modding Tools Content, and whether [link](Command-Link) or [generate](Command-Generate) adds it back.

For a mod with `externalize` on in its `dependencies`, it shows the game packages that have the most of what `levels.package` lists. See [generate](Command-Generate).

### Parameters

`--show-cfg` will also print the contents of the `itemV2.cfg` file.

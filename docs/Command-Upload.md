Upload a new version of a mod to Steam Workshop.

    vmb upload {<mod_name1> <mod_name2>... | --all}  [-n <changenote>] [--open] [--skip]

### Description

Upload the last built version of one or more mods using a .cfg file in each mod's folder (`itemV2.cfg` by default, can be overwritten by `--cfg` parameter).

### Parameters

`--all` - must be set in order to upload all mods.

`--changenote` or `--note` or `-n` - list of changes made.

`--open` or `-o` - opens the mod's url after uploading.

`--skip` or `-s` - only uploads the contents of the .cfg file.

### Notes

- To change a mod's title, description etc. edit the .cfg file manually.
- Workshop only creates an entry in the changelog if the content was changed.
- If multiple mods are specified, they will all be uploaded with the same changenote.
- `visibility` in the .cfg file can be `public`, `friends`, `private` or `keep_as_is`. Use `keep_as_is` to keep a mod Unlisted. Any other value works like `keep_as_is`.

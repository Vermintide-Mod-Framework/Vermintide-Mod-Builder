When creating a mod, a template folder will be copied to act as a boilerplate for your mod.
You can customize this template or create your own.

- The template folder is determined by `template_dir` in .vmbrc, or `--template` when creating a mod. This path can be relative or absolute. A relative path is looked for in the mods folder given with `-f`, then the current folder, then `mods_dir` from .vmbrc, then your user folder (`%userprofile%`). If it's in none of them, it's relative to the folder of the executable.
- Certain strings will be replaced with their corresponding values when creating a new mod.
  These are `%%name`, `%%title` and `%%description` for content of files and `%%name` for names of files and folders.
- Files which should be excluded from such alteration can be specified in `template_core_files`. They will simply be copied over.

Every template must have `item_preview.png` in it as that is used for the mod preview picture. If you want to change the name or the format of this file, specify it in .vmbrc -> `template_preview_image`.

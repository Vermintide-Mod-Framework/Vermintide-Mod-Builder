# vmb 2: making levels

The level editor only works in its own project, the Modding Tools Content. vmb sets the Content up to work on a mod's
levels while their files stay in the mod. The commands for it (the user's design, 2026-12-04):

```
vmb add <kind> <mod_name> <name>
vmb sync <mod_name>
```

## vmb add

`vmb add <kind> <mod_name> <name>` adds something to a mod. `level` is the only kind so far; other kinds get their own
place here without a new command each. An unknown kind is an error that lists the kinds there are.

`vmb add level <mod_name> <level_name>`, as `vmb add-level` did:

- In the mod: `levels/<mod_name>/<level_name>/world.level`, the editor's empty level with the game's skydome and one of
  its environments. A level that is already there is kept.
- In the Content, the same as `vmb sync` does for the level (below).

The level's name is lower case letters, digits and `_`, starting with a letter, and no level of the game may have it.

`vmb add-level` is gone, not kept as another name: it was only in the 2.0.0 alpha builds.

## vmb sync

`vmb sync <mod_name>` sets the Content up again for every level the mod has, the folders of `levels/<mod_name>` with a
`world.level`. It is for when the Content lost what `vmb add level` put there: a reinstall or a file check takes the
junction away, and an update of the Content can bring back its own `mod_tools` files without the mod's entries. It
also links the levels again after the mod's folder moved. For each level it makes, where they're missing:

- the junction `levels/<mod_name>` in the Content, to the mod's `levels/<mod_name>`, so the editor opens and saves the
  mod's own files, the units and anything else under that folder included. A junction that points elsewhere, or a
  real folder in its place, is an error;
- the level's package, `resource_packages/levels/<mod_name>/<level_name>.package`;
- that package in the `mod_tools` DLC's list, `resource_packages/dlcs/mod_tools.package`;
- `LevelSettings.<level_name>` in `scripts/settings/dlcs/mod_tools/level_settings_mod_tools.lua`, so the level can be
  played from ToolCenter with `-auto-host-level <level_name>`.

Sync never changes the mod's own files. What is already in the Content is left as it is.

## Not decided

- Whether `vmb add level` also sets up the mod's side: the level in the mod's package, the `mod.levels:add` call
  (Custom Missions) and the texts of its name and description. These are what stop a new level from showing in the
  game at all.
- Other kinds for `vmb add`: a unit under `levels/<mod_name>/units`, a level's map picture, its terror events or
  missions.

## Status

- [x] The plan (2026-12-04).
- [x] `vmb add level`, in place of `vmb add-level`.
- [x] `vmb sync`. Run on Mini-Missions and Red Moon Inn, which were set up already: it found their levels and changed
  nothing. Run on a copy of the Content's `mod_tools` files with a mod of two levels and a `units` folder: the first run
  linked the folder and registered both levels, a second run added nothing, and `vmb add level` for a third reused the
  link.
- [x] README and help.

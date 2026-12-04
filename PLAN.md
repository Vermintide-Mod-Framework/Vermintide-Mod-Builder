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

`vmb add level <mod_name> <level_name>`:

- In the mod: `levels/<mod_name>/<level_name>/world.level`, the editor's empty level with the game's skydome and one of
  its environments. A level that is already there is kept.
- In the Content, the same as `vmb sync` does for the level (below).
- The mod's side, so the level shows in the game (the user asked, 2026-12-04). Each is added only if the mod doesn't
  have it, and a file the mod doesn't have is left out with a note:
  - the mod's package, `resource_packages/<mod_name>/<mod_name>.package`: the level under `level`, and
    `levels/<mod_name>/<level_name>/*` under `lua`, for the files the editor's bake tools write next to the level;
  - the mod's script, `scripts/mods/<mod_name>/<mod_name>.lua`: `mod.levels:add` with the level's `display_name`,
    `description_text` and `level_name`, which adds it to the game through the Custom Missions mod. Before the first
    one, a check that stops with an error when Custom Missions didn't load first, naming the mod by its `_data.lua`
    name;
  - the mod's localization: `level_<level_name>`, the level's name made from its key (`my_level` is "My Level"), and
    `level_<level_name>_description`, empty, which the map shows as no description.

  Custom Missions fills in every other `LevelSettings` field. `vmb sync` never adds these, since they are the mod's
  own files.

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
- [x] `vmb add level` sets up the mod's side. Run on a copy of Example Mission, from vmb's template: two levels went
  into its package, script and localization, adding the first again kept everything, and `vmb sync` after it changed
  nothing.
- [ ] Built and played: a level added this way, built with `vmb build`, on the map in the game. Not done yet; the
  `lua` wildcard on a level folder with no Lua files in it is the part least sure to compile.

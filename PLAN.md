# vmb 2: making levels

The level editor only works in its own project, the Modding Tools Content. vmb sets the Content up to work on a mod's
levels while their files stay in the mod, and gives each level the files a level needs. The commands for it (the
user's design, 2026-12-04):

```
vmb add <kind> <mod_name> <name>
vmb remove <kind> <mod_name> <name>
vmb sync [<mod_name1> <mod_name2>...]
```

## The mod's config

A mod's levels are listed in `config.json` (the user's name) in the mod's folder (the user asked, 2026-12-04: finding them from the mod's
files is fragile). It is JSON:

```json
{
  "levels": {
    "my_level": {}
  }
}
```

`vmb create` makes it with empty top-level sections, `levels` and `resolve` (the user asked, 2026-12-05), unless the
template has one. `vmb add level` adds a level to it, and `vmb sync` reads it.

`resolve` changes what `vmb resolve` takes (the user asked, 2026-12-05): `ignore` lists game files it doesn't take or
follow, such as resources the mod uses from the game's packages while it runs, which resolve would otherwise take from
the paths in the mod's Lua; `include` lists game files it takes and follows though no file of the mod names them. Each
entry is a resource path, with or without the extension, where `*` is any part of a name and `**` any number of folders.
`ignore` wins over `include`. A setting that isn't a list of paths is an error. A level's object is empty for now; settings vmb may need
for a level later go there. A mod without `config.json` has no levels as far as vmb knows, so mods set up by hand, like
the ones made before this, are left alone.

## Who owns which file

- vmb owns `scripts/mods/<mod_name>/levels.lua`, which it makes from `config.json` on every `vmb add level` and
  `vmb sync`. It checks that Custom Missions loaded, and adds each level with `mod.levels:add`, giving it the level's
  `level.lua`. It returns the levels Custom Missions returned, by name. Changes to it are lost.
- Everything else is the mod's own. vmb makes a file once, when it's missing, and never reads the mod's files to find
  out what the mod has.

## vmb add

`vmb add <kind> <mod_name> ...` adds something to a mod. The kinds are `level` and `soundbank`; other kinds get their
own place here without a new command each. An unknown kind is an error that lists the kinds there are.

`vmb add level <mod_name> <level_name>` adds the level to `config.json`, makes the files below where they're missing,
writes `levels.lua`, and sets the Content up for the level, as `vmb sync` does.

The level's folder, `levels/<mod_name>/<level_name>`:

- `world.level`, the editor's empty level with the game's skydome and one of its environments;
- `level.lua`, the level's definition for `mod.levels:add` (the user asked for boilerplate for everything a level
  needs, 2026-12-04): its name and description texts, the level, and the three files below;
- `level_settings.lua`, more `LevelSettings` fields, empty;
- `missions.lua`, the level's missions by name, empty;
- `terror_events.lua`, `terror_events` and `weighted_random_terror_events`, empty.

The data files don't use the mod, so editor test runs can load them too (see `vmb sync`). A level can also have a
`toolcenter.lua`, which vmb doesn't make (see the Content section).

Once per mod, added to the mod's own files where they don't have it:

- its script, `scripts/mods/<mod_name>/<mod_name>.lua`: `local levels = mod:dofile("scripts/mods/<mod_name>/levels")`,
  then a `return` when `levels` is nil. `levels.lua` returns nil when Custom Missions Support is missing, after it
  reports it, so the script has one check (the user's idea). They go under the
  script's `local mod = get_mod("<mod_name>")` line, so the code below can use `levels` (the user asked, 2026-12-06: the
  line went at the end of the script, and every conversion moved it up by hand). A script without that line is left
  as it is;
- its package: the level under `level`, and `levels/<mod_name>/<level_name>/*` under `lua`, which has the level's Lua
  files and the ones the editor's bake tools write next to the level;
- its localization: `level_<level_name>`, the level's name made from its key (`my_level` is "My Level"), and
  `level_<level_name>_description`, empty, which the map shows as no description.

Then it resolves the mod's sources, as `vmb resolve` does (the user asked, 2026-12-05): the new level uses the
game's skydome and environment, so a mod without `sources.txt` failed its first build, and a mod with one may not list
them yet. The list is only written when it changed.

Custom Missions fills in every other `LevelSettings` field. The level's name is lower case letters, digits and `_`,
starting with a letter, and no level of the game may have it.

`vmb add-level` is gone, not kept as another name: it was only in the 2.0.0 alpha builds. `vmb resolve-sources` is
`vmb resolve` the same way (the user asked, 2026-12-05), to match the watch action's name.

### Explicit defaults

The level's files list their settings with the values the level gets without them, so the modder sees what there is
to change (the user asked, 2026-12-06). Making the level playable is not a goal: `world.level` stays empty.

A setting the game or Custom Missions fills in when it's missing is written with that value. A setting whose
absence means something no value can say is written as a comment, saying what leaving it out does. Each setting
gets one short comment saying what it does.

`level_settings.lua`, which editor test runs read too, so they run with the same settings as the game:

| Setting                       | Value                                           | Where the value comes from                                                                                                                                                                                                                                                            |
| ----------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `conflict_settings`           | `"default"`                                     | the game's fallback (`level_transition_handler.lua`, `conflict_director.lua`)                                                                                                                                                                                                         |
| `climate_type`                | `"default"`                                     | the game's fallback (`conflict_director.lua`). Enemy and hero units pass it to `subflow/climate_type_set` in the Content: `"snow"` sets the `snow` material property to 1 on all their materials, anything else to 0. Karak Azgaraz, the Wizard's Tower and the Carousel use `"snow"` |
| `default_surface_material`    | `"stone"`                                       | the game's `DefaultSurfaceMaterial` (`material_effect_mappings.lua`)                                                                                                                                                                                                                  |
| `use_mini_patrols`            | `false`                                         | the game only runs them when it's set                                                                                                                                                                                                                                                 |
| `boss_events`                 | `{ recurring_distance = 300, safe_dist = 150 }` | the game's fallback when `boss_spawning_method` isn't set (`level_analysis.lua`)                                                                                                                                                                                                      |
| `boss_spawning_method`        | comment                                         | left out, boss events come every `recurring_distance` meters along the main path, from `safe_dist` on. `"hand_placed"` uses the level's boss waypoints, `"bypassed"` spawns none                                                                                                      |
| `rare_events`                 | `{ recurring_distance = 1500, safe_dist = 50 }` | the game's fallback (`level_analysis.lua`). `disabled = true` turns them off                                                                                                                                                                                                          |
| `ambient_sound_event`         | `"silent_default_world_sound"`                  | Custom Missions' default                                                                                                                                                                                                                                                              |
| `environment_state`           | `"exterior"`                                    | Custom Missions' default                                                                                                                                                                                                                                                              |
| `knocked_down_setting`        | `"knocked_down"`                                | Custom Missions' default                                                                                                                                                                                                                                                              |
| `player_aux_bus_name`         | `"environment_reverb_outside"`                  | Custom Missions' default                                                                                                                                                                                                                                                              |
| `source_aux_bus_name`         | `"environment_reverb_outside_source"`           | Custom Missions' default                                                                                                                                                                                                                                                              |
| `level_particle_effects`      | `{}`                                            | Custom Missions' default                                                                                                                                                                                                                                                              |
| `level_screen_effects`        | `{}`                                            | Custom Missions' default                                                                                                                                                                                                                                                              |
| `locations`                   | `{}`                                            | Custom Missions' default                                                                                                                                                                                                                                                              |
| `environment_variations`      | comment                                         | left out, the level has only its own environment                                                                                                                                                                                                                                      |
| `loading_screen_wwise_events` | comment                                         | left out, no lines are spoken on the loading screen                                                                                                                                                                                                                                   |
| `pickup_settings`             | Farmlands' `pickup_settings`, as they are       | a game level's (the user's choice, 2026-12-06). Left out, no pickups spawn: the game warns "CURRENT LEVEL HAS NO PICKUP DATA" (`pickup_system.lua`)                                                                                                                                   |

`level_image`, `loading_ui_package_name` and `description_text` are Custom Missions' defaults too, but `level.lua`
sets the level's own.

`level.lua` adds Custom Missions' own fields:

| Field         | Value   | Where the value comes from                                                                            |
| ------------- | ------- | ----------------------------------------------------------------------------------------------------- |
| `hidden`      | `false` | the map shows a level unless it's set                                                                 |
| `group_order` | `0`     | Custom Missions sorts a level without it as 0                                                         |
| `group`       | comment | left out, the level's row on the map is named after the mod. It's a text id in the mod's localization |

`packages` is in `level_settings.lua`, `{}` by default: Custom Missions' default, since the level's resources are in
the mod's package. Editor test runs add its packages to their own list, which has the level's package in the Content
(`vmb_level_settings.lua`), instead of replacing it (the user asked, 2026-12-06, so Red Moon Inn could list the keep's
packages there). `level.lua` has no `packages` field, as one there would replace `level_settings.lua`'s in the game.

`missions.lua` and `terror_events.lua` stay empty: an empty table is their default.

These only go into new levels. vmb doesn't edit a level's files once they exist.

The pickups are Farmlands' from the game's `scripts/settings/level_settings.lua`: `default` and `normal`, each with
`primary` (on the main path) and `secondary` (off it) counts, `painting_scrap` included. The game looks them up by
the difficulty's name (`pickup_system.lua`): `normal` is Recruit, and every other difficulty falls back to
`default`. Painting scraps are an
ordinary pickup in the game (`settings/equipment/pickups.lua`), counted at the level's end like the tomes.

The SDK guide (`sdk/doc/ModToolsDocs.pdf`, "Level_settings Lua files") was checked against this (the user asked,
2026-12-06). Its minimum settings have the same values as Custom Missions' defaults above. Where it differs:

- it lists `loading_bg_image = "loading_screen_1"`, which the game's code never reads, so it's left out;
- it lists `no_terror_events = true`, which turns off a level's terror events. vmb's levels have them, so it's left
  out;
- its mini patrols setting is `mini_patrol`, which the game's code doesn't read from a level's settings. The game reads
  `use_mini_patrols`, so that's the one written;
- `conflict_settings = "disabled"` turns off the conflict director, for a level without bosses or specials. The
  comment says so;
- its pickup example has other counts than Farmlands'. Farmlands' are a level the game ships. Its comment says
  `normal` is for "normal/hard/harder/hardest", but the game only uses it for `normal`, Recruit.

### The level's pictures

`vmb add level` gives the level default pictures, which the modder replaces by overwriting PNGs (the user asked,
2026-12-05). Custom Missions takes three pictures for a level:

| Picture             | Shown on                                                                                           | Size                                                          | Default                                     |
| ------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------- |
| `level_image`       | the map, the victory screen, the score screen, the lobby browser's selected game, the mission vote | 168 by 168, cut to the map's octagon, the corners transparent | `level_image_any`                           |
| `small_level_image` | the lobby browser's list of games                                                                  | 97 by 58, with a black edge 2 pixels wide                     | `any_small_image`                           |
| `loading_screen`    | the loading view, while the level loads                                                            | 1920 by 1080, dark bands at the top and the bottom            | black, with `level_image_any` in the center |

The defaults are question marks (the user's choice). vmb cuts and converts nothing at run time. It ships them in
`embedded/templates/level/` and copies them as they are:

- `level_image.png` and `small_level_image.png`, cut from `gui/1080p/level_images/gui_level_images_atlas.png` in the
  Content at the UVs in `scripts/ui/atlas_settings/gui_level_images_atlas.lua`;
- `loading_screen.png`, a black 1920 by 1080 picture with `level_image.png` in its center (the user's choice). The
  picture fades into the black from 40 to 78 pixels from its center, with a smoothstep curve, so the octagon's edge
  doesn't show (the user asked, 2026-12-05). Made once with a script.

The map pictures are the ones the game shows for a level without them, so they look the same as no pictures. What they
add is the wiring, so pictures of the modder's own need nothing but the PNGs. The loading screen is new: without it,
Custom Missions shows the game's `loading_screen_1`.

How a level gets a picture of its own through Custom Missions, as `test_level` and the Vermintide 1 mini-missions port
do:

- a PNG, with a `.texture` next to it in the `texture_categories/gui` category;
- a `.material` with the `gui:DIFFUSE_MAP` shader and the texture as its `diffuse_map`, in the mod's package under
  `material`;
- the level's definition naming them:
  - `level_image` and `level_image_material`: the material's entry is named after the picture, and Custom Missions
    registers it with VMF by that name;
  - `small_level_image` and `small_level_image_material`: the same, and Custom Missions adds the name to the game's
    textures that aren't in an atlas;
  - `loading_screen`: Custom Missions hooks `LoadingView.texture_resource_loaded` to pass it on. The loading view
    draws the material `materials/ui/loading_screens/<loading_screen>`, so the material has to be at that path, and
    its entries are `loading_screen` and `loading_screen_point_sample`, as the game's are. Red Moon Inn does the same
    with its own hook.

Level names only have to be unique within a mod, so the names vmb gives have the mod's name too.

So `vmb add level` makes, where they're missing:

- in the level's folder `levels/<mod_name>/<level_name>`: the three PNGs, a `.texture` for each, as `test_level`'s
  and Well Watch's, with the PNG's path without its extension as its input, and the `.material` files of the two map
  pictures, with the entries `level_image_<mod_name>_<level_name>` and `level_image_<mod_name>_<level_name>_small`;
- the loading screen's material, `materials/ui/loading_screens/loading_screen_<mod_name>_<level_name>.material`, where
  the game looks for it, with the texture in the level's folder.

It adds the three materials under `material` in the mod's package, and `level.lua` gets the five fields. The level's
folder is linked into the Content, so ToolCenter compiles the pictures with the level.

To use pictures of their own, the modder overwrites the PNGs with pictures of the same size and shape. The README
says how, and that a loading screen has the game's dark bands where the loading text goes.

#### The resources folder

`resources/` in vmb's repo has files that help the modder make the pictures (the user asked, 2026-12-05). The release
zip has it next to `.template` and `.template-vmf`: `build.js` lists it in `ZIP_FOLDERS`, and `.gitignore` allows it.
vmb itself never reads it.

There are two kinds, named by how they're used (the user asked, 2026-12-05): a `_mask` is a layer mask, and an
`_overlay` goes over the modder's picture.

- `level_image_mask.png`: the map picture's octagon, 168 by 168, white where the picture shows and black where it's cut,
  with the edges smoothed. It is the alpha of the game's `level_image_any`. The modder uses it as a layer mask on their
  picture.
- `small_level_image_overlay.png`: the small picture's black edge, 97 by 58. It is black and opaque 2 pixels deep at
  each side, and transparent inside. The game's `any_small_image` is opaque everywhere, with its outer 2 pixels pure
  black, so the small picture needs no mask (the user chose an overlay, 2026-12-05).
- `loading_screen_overlay.png`: the game's dark bands for a loading screen, 1920 by 1080. It is black, opaque at the
  top and the bottom, fading to transparent over 36 rows, and transparent in between. The bands' ragged edges are the keep's loading screen's (`loading_screen_15` in the Content), found in each
  column as Red Moon Inn's `tools/make_loading_screen.py` finds them. They end at rows 103 to 114 at the top and 963 to
  986 at the bottom.

They are made once and committed, like the default pictures.

`vmb remove level` takes the three materials out of the mod's package. The files stay: the level's folder is kept, and
so is the loading screen's material.

Open:

- levels added before this. Their `level.lua` is the modder's and vmb doesn't edit it, so running `vmb add level`
  again would make the files and the package entries, but the modder adds the five fields to `level.lua` by hand.

## vmb remove

`vmb remove <kind> <mod_name> <name>` takes out what `vmb add` put in (the user asked, 2026-12-04). It has the same
kinds as `vmb add`.

`vmb remove level <mod_name> <level_name>` removes the level from `config.json` and writes `levels.lua` again. It
takes out of the mod's package the level and its `lua` entry, and out of its localization the level's name and
description. In the Content, it deletes the level's package and its terror events file, takes them and the level's Lua
files out of `mod_tools.package`, and removes `LevelSettings.<level_name>` and the loop that merges its
`level_settings.lua`, with their comments.

It keeps the level's folder, `levels/<mod_name>/<level_name>` (the user's choice): it's the mod's own work, and the
user deletes it. The junction stays too, since the folder is still there. The line in the mod's script that runs
`levels.lua` stays, as `levels.lua` still exists.

A level that isn't in `config.json` is an error, and so is a `LevelSettings.<level_name>` in the Content that isn't
this level's. Either way nothing is changed.

## vmb add soundbank

`vmb add soundbank <mod_name> [<bank_name>] [<file_path>]` puts a sound bank made in Wwise into the mod (the user
asked, 2026-12-05). Making the bank is not part of vmb. Fixing it and adding it to the mod is.

`<file_path>` is the `.bnk` that Wwise 2018.1 generated, the version the game uses. For example:
`vmb add soundbank my_mod my_wwise_project/GeneratedSoundBanks/Windows/my_sounds.bnk`, relative to the current folder.

`<bank_name>` is the bank's name in the mod. Without it, the bank is named after the file.

The exporter also reads files next to the `.bnk` that Wwise wrote with it:

- `SoundbanksInfo.xml`, the events and files of every bank Wwise generated. The exporter stops without it;
- `<file name>.txt`, Wwise's listing of the bank;
- the streamed `.wem` files the bank uses, if it streams any. Red Moon Inn's bank streams none.

The other `vmb add` kinds take one name, so this kind reads its own arguments after the mod name:

- a bank name and a file: that bank from that file;
- one argument ending with `.bnk`: that file, with the bank named after it;
- one other argument: that bank again, from its file in `config.json`;
- none: every bank in `config.json` again, from their files.

The last two are for after changing banks in Wwise (the user asked, 2026-12-05). The file path is typed once. `vmb
sync` doesn't export banks: it only sets up the Content, it's quick and needs no SDK, and `vmb watch` runs it at
start.

It does, in order:

1. Exports the bank with the SDK's `sdk/tools/wwise/wwise_exporter.exe`, into a temporary folder. It writes
   `<name>.wwise_bank`, `<name>.wwise_bank_metadata`, `<name>.wwise_dep`, `project.wwise_metadata` and a
   `<id>.wwise_stream` for each streamed file. It exits with 0 even when it fails, so vmb checks that the files are
   there and prints what the exporter printed when they aren't. The mod is left as it was. The SDK's
   `wwise_single_event_exporter.exe` takes the metadata file's name, but it failed on Red Moon Inn's bank: "Bank
   red_moon_inn_music not found in sound banks info".
2. Renames the files to `<bank_name>`. The metadata becomes `<bank_name>.wwise_metadata`, so two banks from different
   Wwise projects don't overwrite each other's `project.wwise_metadata`. The `.wwise_dep` names the new bank and
   metadata, and the metadata's entry under `banks` gets the bank's name. The game's own metadata names its banks by
   their resource names.
3. Fixes what the game can't load:
   - the version in the bank's header becomes the game's own banks' version, `28bc1192`, since the game checks it;
   - `duration_type = null` in the metadata becomes `"Unknown"`. The game's compiler needs a value, and the exporter
     leaves it empty: it gets durations from Wwise, not from the generated files. `"Unknown"` is what the game's own
     example mod events (`mod_sound_event_01` and the like in the Content's `project.wwise_metadata`) have.
4. Copies the files into the mod's `wwise/<mod_name>`, replacing the bank's old ones. Then it deletes the files the
   bank's old `.wwise_dep` listed that no bank in `config.json` uses now: streams it no longer uses, and a
   `project.wwise_metadata` from a bank exported by hand before.
5. Adds the bank to `soundbanks` in `config.json`, as `"<bank_name>": { "file": "<file_path>" }`, the way levels are
   listed (the user asked, 2026-12-05). vmb goes by `config.json` to know which banks the mod has, never by its files.
   The file is relative to the mod's folder, so the mod and its Wwise project can move together. Other fields in the
   entry are kept.
6. Adds `wwise/<mod_name>/<bank_name>` under `wwise_dep` in the mod's package. The mod doesn't need `Wwise.load_bank`:
   Red Moon Inn and Unreal Tournament only list their banks there.
7. Links `wwise/<mod_name>` into the Content, as `vmb sync` does.
8. Lists the bank under `wwise_dep` in each of the mod's level packages in the Content,
   `resource_packages/levels/<mod_name>/<level_name>.package`, so ToolCenter test runs load it. The game's own level
   packages list their banks the same way, like `wwise/level_bell` in `bell.package`. `vmb add level` and `vmb sync`
   list the banks in `config.json` there too.

Red Moon Inn's `tools/make_music_bank.py` does steps 1 and 3 by hand for its music. vmb's export of its bank is the
same, byte for byte.

Adding a bank that's already there replaces its files, so the same command updates a bank.

`vmb remove soundbank <mod_name> <bank_name>` deletes the bank's `.wwise_dep` and the files it lists, apart from ones
another bank in `config.json` uses. It takes the bank out of the mod's package and the level packages in the Content,
and last out of `config.json`, so a failed remove can be run again. A bank that isn't in `config.json` is an error,
even if its files are there. The help shows both kinds as `vmb remove {level|soundbank} <mod_name>
<asset_name>` (the user asked, 2026-12-05).

## vmb sync

`vmb sync <mod_name>` writes `levels.lua` again and sets the Content up again for every level in `config.json`. It is for
when the Content lost what `vmb add level` put there: a reinstall or a file check takes the junction away, and an
update of the Content can bring back its own `mod_tools` files without the mod's entries. It also links the levels
again after the mod's folder moved. It takes several mod names, and without any it syncs every mod that has levels
(the user asked, 2026-12-05). It makes, where they're missing:

- the junction `levels/<mod_name>` in the Content, to the mod's `levels/<mod_name>`, so the editor opens and saves the
  mod's own files, the units and anything else under that folder included. A junction that points elsewhere, or a
  real folder in its place, is an error;
- if the mod has its own sound banks in `wwise/<mod_name>`, the junction `wwise/<mod_name>` to it, the same way (the user
  asked, 2026-12-04). The game only loads banks from `wwise` (`data_dir` in the Content's `settings.ini`), so without it
  editor test runs can't load the mod's own banks, such as Red Moon Inn's music;
- the level's package, `resource_packages/levels/<mod_name>/<level_name>.package`;
- that package in the `mod_tools` DLC's list, `resource_packages/dlcs/mod_tools.package`;
- `LevelSettings.<level_name>` in `scripts/settings/dlcs/mod_tools/level_settings_mod_tools.lua`, so the level can be
  played from ToolCenter with `-auto-host-level <level_name>`. It has the level's `level_settings.lua` merged in, and
  terror events;
- `scripts/settings/terror_events/terror_events_<level_name>.lua`, which the game loads at boot for a level with terror
  events. It adds the level's missions to `Missions`, as Custom Missions does in the game, and returns the level's
  terror events as the game unpacks them, `{ terror_events, weighted_random_terror_events }`;
- that file and the level's three Lua files under `lua` in `mod_tools.package`, since the game loads them at boot,
  before any level's package;
- the game's level statistics for the level, in `scripts/settings/dlcs/mod_tools/statistics_definitions_mod_tools.lua`,
  which the `mod_tools` entry of the Content's `scripts/settings/dlc_settings.lua` names under `statistics_definitions`
  and `mod_tools.package` lists (the user asked, 2026-12-05). Winning a level run from ToolCenter stopped on a script
  error: the game reads the hero's `completed_levels_<hero>` statistic for the level, which it only makes for levels in
  `UnlockableLevels`, and vmb's levels aren't in it, as Custom Missions keeps its missions out. In the game, Custom
  Missions makes the statistics; no mods load in ToolCenter. The file has one `add_level_statistics("<level_name>")` line
  per level and makes the statistics Custom Missions makes, but two, which the game only uses when it records a won
  mission, which it does only for its own levels:
  - the completed difficulty, with its name in `LevelDifficultyDBNames`. A player has none of these statistics until
    the game writes one, so reading one gives nil. With a name, winning reads the level's completed difficulty as nil
    and stops on an error (the user's second ToolCenter run); without one, the game reads it as 0;
  - the mission streak: other DLCs' files make its careers, possibly after this one.

  They have no `database_name`, so the game doesn't send them to the backend. vmb writes the whole file again whenever
  it changes, with its current text and the levels' lines, so the Content gets vmb's changes to the text.
  `vmb remove level` takes the level's line out.

- `editor_requires.lua` in the Content's top folder (the user asked, 2026-12-05). The level editor loads it on startup
  if it's there (`sdk/core/editor_slave/level_editor/boot.lua`), and the Content doesn't ship it. It loads `DLCUtils`
  and the util scripts the game's boot loads first. Without it, the Path Generator fails: another mod dev got
  `loop or previous error loading module 'scripts/settings/dlcs/morris/morris_buff_settings'`, and that file requires
  `deus_power_up_settings`, which uses `DLCUtils`. vmb had this as `vmb setup-content` until 0f16124 removed it, on
  the belief that an SDK update covered it; the SDK still doesn't load `dlc_utils`. An existing file is kept, and
  `vmb remove level` leaves it, since every mod's levels need it.

What is already in the Content is left as it is, apart from the links, which sync always makes again (see below).

Every level needs its own occlusion culling tome, `world.tome`, which the level editor computes (the user, 2026-12-04).
A package that lists a tome that doesn't exist won't build ("Resource not found"), and Umbra can't compute one for an
empty level ("scene has nothing to compute"), so `vmb add level` can't give a new level one. Once a level has a
`world.tome`, sync lists it under `tome` in the mod's package and the Content's level package, as the game's level
packages do. That is the only change sync makes to the mod's own files besides `levels.lua`. For a level without one,
it warns.

### Making the links again

Sync makes ToolCenter's compiler pick up changes in the mod's linked folders (the user asked, 2026-12-04). The compile
server only recompiles what its directory watcher reports: the first compile after it starts checks everything, and
later ones skipped all packages after the mod's files changed. A test watcher on a folder with a junction to a folder
on another drive saw nothing for a file written through either path, its time changed or its rename, but it did see
the junction being removed and made again. So sync removes and makes again the junctions `levels/<mod_name>` and
`wwise/<mod_name>` that already point at the mod. It doesn't list them in what it did, since nothing changed.

This was `vmb refresh` until the user folded it into sync (2026-12-05). Refresh worked without `config.json`, so mods
whose levels were set up by hand, like Red Moon Inn, lost it: sync only handles mods with levels in `config.json`.

## vmb watch

Saving a level in the editor writes through the junction, so playing it from ToolCenter didn't compile the save either.
So `vmb watch` runs actions on a changed mod (the user's design, 2026-12-04): `watch_actions` in `.vmbrc` picks them
from `sync`, `resolve` and `build`. `--actions sync,build` replaces that list for a run, and `--no-<action>`
takes one out (the user asked for `--no-`, 2026-12-05). `--actions` was dropped with it by mistake: the user never
asked for that, and it's back. The default is all three. Turning them all off is an error. They
always run in that order, whatever order they're listed in (the user asked): sync writes the mod's `levels.lua` and
package, which resolve and build read. An unknown action is an error.

There was a fourth action, `refresh`, which ran after build. It didn't need the build, and a failed build skipped it,
so the user folded it into sync (2026-12-05).

When it starts, `vmb watch` runs `sync` once per mod, if it's turned on, before its watcher starts,
so changes made while it wasn't running (a Steam update, a level saved in the editor) are caught up on. Resolve and
build don't run at start: the user ruled that out (2026-12-05), as a build of every watched mod is slow.

- `sync` does nothing for a mod without levels in `config.json`.
- `resolve` only runs for a mod that has a `sources.txt`, so mods that build from their own folder keep doing that.
- A failed action stops the mod's other actions for that change, since each relies on the ones before it.
- A change counts once the file has been unchanged for 2 seconds, so a big level isn't read while the editor writes it.
- Changes to the editor's working files in a level's folder don't start the actions: `*.level.backup`,
  `*.umbrascene`, `Generator.DataIndex`, `Generator.GenIO`, `*.ClientInput` and `*.processed`. The game's own levels
  don't have them.
- `resolve` writes `sources.txt` only when the list changed, and `sync` only writes what's missing.
- After its actions, watch remembers what `sources.txt` and the levels script hold. A change to them is skipped only
  when they still hold that, so watch doesn't run again on its own writes. The same files changed by hand, or by a
  `vmb resolve` run by hand, still start the actions (the user asked, 2026-12-06).
- Folders and files whose name starts with a dot are ignored, at any depth in the mod.
- `Watching <mod>...` is printed once the watcher has read the mod's folder. It was printed before the start actions,
  so a change made right after it could be missed.
- Changes to several files at once queue the mod once.
- The ignored files go to chokidar's `ignored` option. They were `!` patterns among the watched paths, which chokidar
  runs through `path.normalize`. On Node 26 that turns `!E:/...` into `.\!E:\...`, so chokidar ignored nothing: each
  build wrote the bundle folder and started the next build (the user saw it, 2026-12-05).

## Templates

The files and text vmb generates are EJS templates in `embedded/templates` (the user asked, 2026-12-05), which pkg
includes in vmb.exe with the rest of `embedded`: `level/` for a new level's files, `mod/` for `levels.lua` and the lines
added to the mod's script and localization, and `content/` for what goes in the Content. `src/tools/templates.js`
renders them. They put values in with `<%- %>`, as they write Lua and SJSON, not HTML. Text added to a file gets the
file's line ends. EJS is 3.1.10, installed with Node 10's npm 6 so the lockfile stays in its version 1 format.

## Node 26, pnpm and unit tests

The user asked (2026-12-05) to move vmb to the latest Node and its package manager to pnpm, and to add proper unit
tests.

- Node 26, the current LTS (26.14.0, "Lithium"). It is installed with nvm next to the others, without switching the
  global Node, and run by its full path.
- pnpm instead of npm: `pnpm-lock.yaml` replaces `package-lock.json`, and `packageManager` in `package.json` names the
  pnpm version. pnpm installs into a flat `node_modules` (`node-linker=hoisted` in `.npmrc`), as pkg packs files it
  finds through `node_modules` and pnpm's default links them from its store.
- vmb.exe: the original `pkg` stops at Node 18. Its maintained fork, `@yao-pkg/pkg`, has a prebuilt Node 26.14.0 for
  Windows, so the target is `node26-win-x64`. `embedded/**/*` stays its assets.
- Unit tests: Node's built-in test runner (`node --test`), so they need no test framework, in `tests/`, run with
  `pnpm test`. They cover what can be checked without the game, the SDK or Steam, on temporary folders: `config.json`,
  the templates, resolve's settings and what it lists from a stand-in Content, adding, removing and syncing
  a level against a stand-in Content, watch's actions, and the Workshop visibility check. The old `vmb-test.js` runs
  `create`, `build`, `publish` and `upload` against Steam; it stays as it is, apart from the unit tests.

## ES modules and code style

The user asked (2026-12-05) to move vmb to ES modules and modern code style and module patterns. `@yao-pkg/pkg` packs
ESM: a test project with top-level `await`, `import.meta.url`, an asset read through it and a CommonJS dependency ran
the same from the exe.

- `"type": "module"` in `package.json`; every file imports and exports, with `.js` in relative paths and `node:` before
  Node's own modules. CommonJS packages (ejs, vinyl-fs, the gulp plugins, glob-watcher, vdf) are imported as defaults.
- Modules that were functions to call once to set themselves up (`modules/cl`, `modules/config`, `modules/cfg`,
  `modules/task_manager`) export named functions and keep their state in the module, with an `init` to call instead.
- `src/lib/pfs.js` uses `node:fs/promises` instead of promisifying `fs`, and keeps its own helpers.
- `import.meta.dirname` instead of `__dirname`.
- `const` unless the variable changes, arrow functions for callbacks, `async`/`await`, template strings, `?.` and
  `??` where they say the same thing more simply. Behaviour stays the same; the unit tests, the commands on Example
  Mission and the exe check it.
- The vendored `src/lib/minimist.js` stays minimist, as an ES module: vmb reads flags it doesn't declare, like
  `--no-build`, which Node's `util.parseArgs` handles differently.
- `build.js`, `vmb-test.js` and the tests move too.
- The source folder is `src` instead of `scripts` (the user asked, 2026-12-05).
- Repeated code is shared: the check that a mod name is a mod's folder (`modTools.modFolderError`) and the mod's
  bundle folders (`builder.getBundleDirs`).

## Pre-releases from GitHub Actions

The user asked (2026-12-05) for a workflow to publish pre-releases to GitHub Releases. `.github/workflows/prerelease.yml`
runs when a tag with a pre-release part (`*.*.*-*`, such as `2.0.0-alpha3`) is pushed, from any branch, as alpha1 and
alpha2 were tagged on map-source-dirs. On Windows, with pnpm and Node 26, it runs the tests, checks that the tag is the
version in `package.json`, runs `pnpm build`, and publishes `vmb-<version>.zip` with `gh release create --prerelease`,
named "VMB v<version>" as the earlier ones, with generated notes. The master workflow, `node.js.yml`, moved to pnpm and
Node 26 too (it still ran `npm ci`), and only releases versions without a pre-release part, so the two never publish
the same version.

Since 2026-12-06 every release needs a tag (the user asked): the workflow is `release.yml`, runs for any version tag
(`[0-9]+.[0-9]+.[0-9]+*`), checks it against `package.json`, and publishes a pre-release when the version has a `-`
part. `node.js.yml` only tests and builds master and its pull requests; it released every push to master with a full
version before.

## vmb self-update

`vmb self-update [--pre]` replaces vmb with the newest release from GitHub (the user asked, 2026-12-06). It was
`vmb update` until 2.0.0-alpha12; renamed because that read like updating a mod (the user agreed, 2026-12-06). There
is no alias: it only shipped in alphas.

0. It checks that it can write in vmb's own folder, `path.dirname(process.execPath)`, before downloading anything. A
   folder it can't write to, such as one under Program Files, is an error that says so.
1. It asks GitHub's API for the repository's releases (`/repos/<owner>/<repo>/releases`). The "latest" endpoint skips
   pre-releases, so it reads the list. Without `--pre` it only takes full releases; with it, pre-releases too. The
   2.0 alphas are pre-releases, so until 2.0.0 is out, updating from an alpha needs `--pre`. The repository is in one
   constant, and the requests send `User-Agent: vmb`, which GitHub's API wants.
2. It takes the newest release whose version is higher than the running one: `2.0.0-alpha6` is below `2.0.0`, and
   `1.9.1` is below both, so it never goes back. With none, it says vmb is up to date. Plain semver would compare
   `alpha6` and `alpha10` as text and put `alpha10` first, so the comparison splits a pre-release part into its word
   and its number (`alpha6` and `alpha.6` both read as alpha, 6). The tags stay as they are.
3. It downloads the release's `vmb-<version>.zip` to a temporary folder and checks its SHA-256 against the `digest`
   GitHub lists for the file. A mismatch is an error, and so is a release without that zip or without a digest.
   Either way nothing is changed.
4. It extracts the zip in the temporary folder with `fflate` (the user's choice, 2026-12-06), which pkg packs into
   the exe. It's pure JavaScript with no dependencies, so it works the same on every machine and in the unit tests,
   and a broken zip throws an error vmb can report. It reads the whole zip into memory, which is fine at its 43 MB.
   Windows' own `tar.exe` was the first idea, but it only ships with Windows 10 1803 and later, and in Git Bash GNU tar
   comes first on the PATH and can't read zip files. It checks that the extracted files include `vmb.exe` before
   touching anything.
5. Only then it replaces everything the zip has in vmb's own folder, not the current folder or `.vmbrc`'s (the user's
   choice): `vmb.exe`, `.template`, `.template-vmf`, `resources` and `LICENSE`. Changes the modder made to a template
   are lost; the README says so. The `mods` folder is left alone, since the zip's is empty.
6. Each of them is first renamed aside, to `<name>.old`, then the new one is moved in. A whole folder is replaced, so
   files a release dropped don't stay behind. Renaming also works for the running `vmb.exe`, which Windows won't let
   be overwritten. When every one is in, the `.old` ones are deleted. If any step fails, the new ones are removed and
   each `.old` is renamed back, so a failed update leaves vmb as it was.
7. It prints the old version and the new one, and a link to the changelog, the new release's page on GitHub (the
   user asked, 2026-12-06).

A `.old` left from an earlier update is deleted first. If it can't be, because an old `vmb watch` still runs that
`vmb.exe.old`, the next free name is used instead (`vmb.exe.old2` and so on), since Windows won't rename onto an
existing file. When vmb starts, it deletes every `vmb.exe.old*` and other `.old` it finds in its folder. One still in
use is left for the next start. A running `vmb watch` keeps using the old exe until it's started again.

It only works from the exe (`process.pkg`). Run from source, it says to update with git instead.

It's an explicit command (the user's choice). Commands don't check for updates on their own, apart from the notice
below.

### The update notice

Once a day, a command run from the exe also checks for a newer release, and prints at the end that one is out and
how to get it (`vmb self-update`, or `vmb self-update --pre`) (the user asked, 2026-12-06).

- The running version decides which releases count: a pre-release hears about pre-releases too, a full release only
  about full releases.
- The check starts with the command and never delays it. vmb doesn't call `process.exit`, so Node would wait for an
  unfinished request: when `vmb()` has the command's exit code, it aborts the request with an `AbortController`, in
  that one place for every command. Its answer is printed only if it came before then. A failed or aborted check
  prints nothing.
- The day of the last check is kept in a small file in the user's folder (`os.homedir()`), `.vmb-update-check` (the
  user's choice, 2026-12-06), not in `.vmbrc`, so the modder's settings aren't rewritten every day. It's written only
  after a check succeeds, so a day offline doesn't silence the notice until the next day.
- GitHub took 0.3 to 1.6 seconds to answer when tried, so a quick command like `vmb info` (about half a second) ends
  first and misses the notice, while a build gets it. A missed check writes nothing, so commands keep trying until
  one gets the answer.
- `vmb watch` keeps running anyway, so its check isn't aborted: it prints the notice whenever the answer comes, once.
  The plan first had it aborted after the first actions, which run in under a second, so it would have missed the
  answer too.
- `vmb`, `vmb help`, `vmb help <command>` and `<command> --help` wait for the answer too (the user asked,
  2026-12-06). They used to return before the check even started. Tried from an exe built as alpha5: each printed the
  notice and ended in 0.6 to 1.9 seconds.
- A check that waits gives up after 10 seconds (`AbortSignal.timeout`), so a stalled connection can't keep vmb
  running.
- `vmb self-update` itself doesn't print the notice.
- The notice is bold yellow, so it stands out from the command's output (the user asked, 2026-12-06). It uses Node's
  `util.styleText`, which leaves it plain when the output isn't a terminal or `NO_COLOR` is set.

GitHub allows 60 unauthenticated API requests an hour, so once a day is far below it.

pkg doesn't follow fflate's `exports` map, so `node_modules/fflate/lib/*.cjs` is listed under `pkg.scripts` in
`package.json`. Without it vmb.exe stopped at start with "Cannot find module ... fflate\lib\node.cjs".

## ESLint

The user asked (2026-12-05) to properly introduce ESLint. The old `.eslintrc.json` was for ESLint 8 and nothing
installed ESLint, so it's replaced by ESLint 10 with a flat `eslint.config.js`: `@eslint/js`'s recommended rules, Node's
globals, and a few more rules that catch mistakes (`curly`, `eqeqeq`, `no-var`, `prefer-const`, `require-await`).
Minimist is linted too (the user asked, 2026-12-05): its `var`s became `let` and `const`. `pnpm lint` and
`pnpm lint:fix` run it, and both workflows run `pnpm lint` before the tests.

Prettier formats the code instead of ESLint's style rules (the user asked, 2026-12-05, after a first try with
`@stylistic/eslint-plugin`): `.prettierrc.json` has four spaces, single quotes, lines up to 120 characters, no trailing
commas, `x => ...` without parentheses, and LF line ends, with two spaces for YAML and Markdown. It formats the
JavaScript, minimist included, the Markdown and the workflows (the user asked, 2026-12-05, to include minimist and
Markdown); `.prettierignore` leaves out JSON and the lockfile (pnpm writes them) and the mod and EJS templates.
`pnpm format` and `pnpm format:check` run it, and both workflows check the format first.

## Comments

The user asked (2026-12-05) for plain comments, written like a normal programmer writes them: short, no restating the
code, no long chains of possessives. Every comment in vmb's code, configs, workflows and EJS templates was rewritten
that way, and minimist's header now says what was changed in it: `--no-x` sets `no-x` instead of `x = false`.

## Docs and the wiki

The user asked (2026-12-05) to keep the wiki in vmb's repo, pack it into the executable for `vmb help`, and publish it
to the wiki from there.

- The pages are in `docs`, named as wiki pages without the `:` the old ones had (`Command-:-Build` is `Command-Build`),
  which Windows can't have in a file name. The user chose to drop it, though vmb 1.x and alphas 1 to 5 link to the
  old names; there are no stub pages under them.
- The old wiki's pages were for vmb 1.x. They're updated for vmb 2: no `-g` or Vermintide 1 folders, `itemV2.cfg`,
  `keep_as_is`, `--dot`, the .vmbrc options vmb 2 has. Pages for `resolve`, `add`, `remove`, `sync` and `refresh`
  are new, from the README. The Linux guide, for the 1.x `linux_support` branch, is dropped (the user asked).
- `pkg` packs `docs` into vmb.exe. `vmb`, `vmb help` and `vmb --help` print the hard-coded usage, the same for all three (the user asked for them to
  match, with the usage, not `Home`). `Home` is only the wiki's front page, not a help topic, and
  `vmb help <topic>` or `vmb <command> --help` a page: a command's name or another page's name, in any case. Markdown
  is stripped for the terminal, and links to other pages say which `vmb help` shows them. An unknown topic lists the
  topics.
- `.github/workflows/wiki.yml`, run by hand, replaces the pages of the repo in the `WIKI_REPO` variable with `docs`,
  pushing with the `WIKI_TOKEN` secret. For now the user points it at a private repo of their own, not the wiki.
- Unit tests check that every command has a page, that links between pages point to pages that exist, and the
  terminal text.

## vmb info

`vmb info` also prints (the user asked, 2026-12-05):

- the visibility from `itemV2.cfg`
- how many files `sources.txt` lists, or that there's none
- the mod's levels from `config.json`, each with whether it's set up in the Content. A level that isn't lists what
  `vmb sync` would add back: the `levels/<mod>` link, the level package, its `mod_tools.package` entry, its
  `LevelSettings` entry, its statistics, `editor_requires.lua`. Without the Content, the levels are listed unchecked.

A `config.json` it can't read is a warning.

Not done: whether the Workshop needs an upload. Comparing the local bundle with the Workshop folder's copy doesn't
say that, as `vmb build` writes both.

## Design review fixes

A review agent read vmb 2 (2026-12-05) and the user asked for its bugs to be fixed:

1. Flags that take no value are declared to minimist, so `vmb build --clean my_mod` no longer reads my_mod as the
   value of `--clean`. The vendored minimist leaves undeclared ones undefined instead of false, so `.vmbrc` values
   still apply.
2. `-c` is only the content folder. `--core` is the only spelling for building with the mod's own core (the user
   dropped `--useModCore` and `--use-mod-core`).
3. `getBundleDir` passed its arguments to `getMappedValue` in the wrong order and always threw, since 1.x. A custom
   `content` folder in the .cfg is now used by `info`, resolve, staging and watch.
4. sync and refresh replace a junction whose target is gone, so sync works after moving a mod. A junction to
   another folder that exists is still an error.
5. `vmb remove level` updates `config.json` and `levels.lua` last, so it can be retried after a failure.
6. The mod's own copy of a game file wins: resolve doesn't list it, and staging copies the mod's.
7. publish validates the template before it writes a new .cfg, so a failure doesn't leave one behind.
8. The bundle folders' old `.stream` files are cleaned before copying the new build.
9. A failed `--clean` stops the build instead of printing "Removed".
10. create reads the new item's ID from the .cfg the uploader writes, not from the uploader's output.

Unit tests cover 1, 3, 4, 5 and 6. 7 to 10 need the SDK or Steam and aren't tested.

The user then asked for the review's improvements too:

- `src/flags.js` declares every flag: its aliases, whether it takes a value, and which commands take it. The parser
  gets its value-less flags and aliases from it, so code asks for one name (`cl.get('ignore-errors')`). The command
  comes first: an unknown command, or a flag the command doesn't take, is an error with exit code 1. `vmb config`
  takes any flag, for .vmbrc keys. Mod names that look like numbers stay strings.
- `add`, `remove`, `sync` and `refresh` no longer print their own usage line. They say what's wrong and point to
  `vmb help <command>` (the user asked).
- The build uses the SDK folder it's given instead of looking it up again, and `vmb watch` only looks it up when
  `build` is one of its actions.
- vinyl-fs, gulp-replace and gulp-rename are gone. `vmb create` walks the template itself: files matching the
  preview or `template_core_files` (now patterns relative to the template, checked with `path.matchesGlob`) are
  copied as they are; the others get the mod's name in their path, and text files get the replacements. Files with a
  zero byte count as binary and are copied as they are. `build --source` copies file by file, since `fs.cp` won't
  copy a folder into its own subfolder. `copyIfDoesntExist` uses `fs.copyFile`.
- `ignored_dirs_per_mod` moved from .vmbrc to each mod's `config.json` as `ignored_dirs` (the user asked). A
  non-empty `ignored_dirs_per_mod` left in .vmbrc is an error that says where it moved.
- Dead code: `taskManager.addTask` and `getCurrentTask`, the `pfs.appendFile` export, and exports used only inside
  their own file. `config.set` stays for the tests. `vmb-test.js` runs create, build, upload and info, without the
  Vermintide 1 flags (not run: it needs Steam and makes a Workshop item).
- New tests: flags and aliases, unknown flags, config defaults and overrides, cfg values, `copySource` and
  `cleanBundleDir`.

## Code review fixes

A review agent read vmb (2026-12-06). The user asked for its bugs to be confirmed with tests first, then fixed:

1. `build --source` didn't copy the source, as the builder never read the flag.
2. `ignored_dirs` weren't skipped when staging a mod with a `sources.txt`.
3. create and publish deleted the .cfg, or the whole new mod, after a failure even when the upload had worked, so the
   Workshop item's ID was lost. They now keep it when the .cfg has an ID.
4. A change in a folder starting with a dot, deeper than the mod's top folder, started watch's actions.
5. A watch run with resolve and build ran twice, since resolve's write of `sources.txt` counted as a change.

Every build now compiles from the staging folder, with or without a `sources.txt` (the user asked, 2026-12-06), so
`ignored_dirs` are skipped the same way and the compiler's source folder is never the mod itself. Watch no longer
ignores `*.tmp` in the mod's top folder, which it did since vmb 1.

Then the user asked for the review's cleanup and its untested parts (2026-12-06):

- One folder check, `modTools.modFolderError`, used by open, publish and `validateModNames`.
- `RegExp.escape` from Node instead of three hand-written escape functions.
- `src/tools/mod_paths.js` builds the paths the level, sound bank and Content tools all need: a path in the Content
  or the mod, the mod's package, a level's folder and its resource.
- `modTools.getModDir` is gone: code calls `config.modDir`. `templater.validateTemplate` reads the template folder
  from config itself.
- Dead code: `cl.set`, five unused `pfs` re-exports, and exports only used in their own file in the updater and
  sound bank tools.
- `vmb config` has tests. It now saves nothing and exits with 1 when a setting can't be set.
- An empty `--actions` is an error.
- `levels.lua` writes each key as `["name"]`, so a level named after a Lua keyword such as `end` works.

The second review (2026-12-06) found that `vmb sync` and `vmb watch` looked for the Content before anything else, so
they failed for every mod without it. The user asked for that to be fixed, and then for the Content to be optional
wherever it can be. `modTools.findContentDir` returns null when it isn't installed:

- Sync, alone or in watch, does nothing without it, even for a mod with levels. Watch looks again on each run.
- Resolve only searches `source_dirs`. The files already in `sources.txt` that aren't there stay listed, since
  resolve can't tell whether the mod still uses them.
- Staging a file that's only in the Content says the Content wasn't found.
- `add level`, `remove level`, `add soundbank` and `remove soundbank` still need it, since setting it up is their job.

The `.cfg` files are libconfig: the SDK's `ugc_tool.exe` reads them with the `libconfig.dll` next to it. The user
asked for a real parser (2026-12-06). `src/lib/libconfig.js` reads the whole file, with escapes, `123L` numbers as
BigInt, arrays, lists, groups and comments, and reports the line of an error. `cfg.readFile` returns the settings, so
regexes no longer pick values out of the text. `libconfig.stringify` writes the `.cfg` vmb makes and escapes its
strings, so a `"` in a title or description no longer breaks the file. A broken `.cfg` is now an error that names the file and line. Before, it read as
missing values.

Every mod built with the new SDK had about 1 MB of the SDK's core packages in it: `renderer.render_config`,
`generate_luts`, `fallback_resources` and others. The templates' `bundle_stripping.sjson`, copied from the SDK's example
mods, said `root_packages = false`, so the compiler built every package it saw, and `core` is mapped in. A new empty
mod built to 11 bundles, about 1.4 MB. With its own package as the only root, it built to one 804-byte bundle. The
user asked (2026-12-06) for staging to write the file and for the templates to lose it. Staging writes
`bundle_stripping.sjson` with the mod's `.package` files as roots. `root_packages` in the mod's `config.json` replaces
them, and `false` builds everything. The mod's own `bundle_stripping.sjson` isn't staged.

A build deleted the old files in the bundle folder and the Workshop folder before it copied anything. When the
Workshop folder's old bundle was locked (EBUSY), the build stopped with the bundle folder already empty. The user asked
(2026-12-06) for each folder to be cleaned and filled in turn: the bundle folder first, then the Workshop folder.

Resolve read every file except a list of binary types. Since it follows single-quoted paths, a Python script in Red
Moon Inn's `tools` folder with `'levels/inn/world'` listed the keep's whole level, about 5,000 files. The user asked
(2026-12-06) for a whitelist instead. Its types come from the Content: every type whose files name resources, which are
the engine's source types and their editor files. The mod's `.lua` is in it too. The 8 MB limit on scanned files is
gone, since it only kept big junk files out and could skip a big unit or animation.

vmb no longer checks the visibility in `-v` and the `.cfg` (2026-12-06). It only allowed `public`, `friends`, `private`
and `keep_as_is`, but modders put other values there to keep a mod Unlisted, which the uploader also does for any
value but the first three. 1.9.1 didn't check it either.

Building a mod without a `sources.txt` from the staging folder was tried with the SDK on a copy of an old mod. It
crashed in the compiler because of the mod's old `core/physx_metadata` folder, the same as before this change. With
that folder removed, it built.

Each fix has a test. Watch's are three runs of the real `vmb watch` against a stand-in Content and compiler, about
12 seconds each.

## Settings from the config modules, not arguments

The user pointed out (2026-12-05) that the 1.x code reads settings from the modules the driver sets up once (`config`,
`cl`, `cfg`), while the v2 code passed raw folders from function to function. The v2 code now does what the 1.x code
does:

- `modTools.getContentDir()` looks the Content up once and keeps it in config as `contentDir`. Commands call it
  first; the level and resolve code reads it from config.
- `level_adder`, `sources`, `mod_config`, `info` and `builder.copySource` take mod and level names. They get the mod's
  folder from `config.modDir(modName)` and its bundle folders from `modTools.getBundleDirs(modName)`, which moved
  there from builder.js.
- `config.modDir` breaks the import cycle between `cfg.js` and `mod_tools.js`.
- `vmb()` catches what a command doesn't, and prints it like the others.
- Tests set `modsDir` and `contentDir` with `config.set`.

## vmb's own files in the Content

A Steam update put the Content's own files back and took Example Mission's entries with them (2026-12-05). The user
asked for vmb to keep its setup in files of its own and patch Steam's files only to run them, with add and sync
bringing everything up to date.

- The game loads the package of every `DLCSettings` entry at boot and runs each entry's `level_settings` and
  `statistics_definitions` (boot.lua, `DLCUtils.dofile`). So vmb is its own DLC: `dlc_settings.lua` gets one
  `DLCSettings.vmb` entry.
- The first ToolCenter run crashed at boot with "Package not loaded: resource_packages/dlcs/vmb": the game can only
  load a DLC package that `resource_packages/boot_assets.package` lists, as it does mod_tools and the other DLCs. So
  vmb also adds `"resource_packages/dlcs/vmb"` to that file's package list. These two lines are the only changes vmb
  makes to Steam-owned files; add and sync put them back, and `info` reports them missing.
- `scripts/settings/dlcs/vmb/vmb_levels.lua` lists every vmb level and its mod, from all mods. vmb reads it back and
  rewrites it; the user chose a Lua file over JSON. `vmb_level_settings.lua` and `vmb_statistics.lua` are fixed Lua
  that go over it when the game loads them. `resource_packages/dlcs/vmb.package` lists each level's package and the
  Lua the game reads at boot, regenerated from the list.
- Each level still has its own package and terror events file. The game finds terror events by the file name
  `terror_events_<level>` (terror_event_blueprints.lua).
- `content_setup.js` does all this; `level_adder.js` keeps the mod's files and the junctions.
- A level can have a `toolcenter.lua` for ToolCenter-only code, such as a conflict director of the level's own (the
  user asked, 2026-12-06). vmb's files in the Content do the set-up every level needs, then call the level's function
  for that step, if the level has the file and the function: `level_settings(settings)` in `vmb_level_settings.lua`, `conflict_directors()` in
  `vmb_conflict_settings.lua`, `statistics()` in `vmb_statistics.lua` and `terror_events(events)` in the level's
  terror events file. The steps are separate because the game builds `LevelSettings` from `state_loading.lua`, before
  `state_ingame.lua` loads `conflict_settings.lua`. `vmb_conflict_settings.lua` is listed in `conflict_settings_files`,
  which the game loads before it works out each director's breeds. The generic set-up stays in vmb's files: the user
  didn't want it copied into every level. vmb doesn't make the script. Its files check for it with
  `Application.can_get("lua", ...)`, as the game does for a level's smart objects (`nav_graph_system.lua`), since a
  `require` of a missing file crashes. `vmb.package` loads all of each level's Lua at boot, so a new script needs no
  sync. A Content set up by an older alpha keeps its old `DLCSettings.vmb` entry and terror events files: no
  migration code between alpha versions.
- A one-time migration moved the user's Content off the old mod_tools setup (example_level and test_level, both
  mod_tools files left exactly as Steam ships them), then was removed: no migration code between alpha versions (the
  user asked, 2026-12-05). A Content set up by an older alpha needs its old entries cleaned up by hand.
- Not yet tried in ToolCenter: that the vmb DLC's package compiles and loads, and that a level plays and finishes.

## Scanner improvements

The user asked (2026-12-05) to improve resolve's scanner, after the design review found what it misses:

- Paths in single quotes count, as Lua uses both.
- A reference with a wildcard, like a package's `"units/props/inn/*"`, takes every resource it matches, with the same
  matching as `include`.
- File and folder names match whatever their case, and paths are compared in lower case, so staging doesn't delete a
  file whose folder is already staged with different capitals.
- `.bsi` files are compressed binaries and aren't read for references anymore.
- Folders whose names start with a dot (unless `include_dot_files`) and the mod's `ignored_dirs` aren't scanned.

On a copy of Example Mission against the real Content, it lists the same 116 files as before, in about a second.

## Level name check

The check that a new level's name isn't one of the game's read every Lua file under the Content's `scripts` (3,463
files, 56 MB) for each level, about half a second each, and still missed every DLC level: the DLCs define theirs in
files under `levels/`. A cache for it was the wrong fix and was reverted (the user meant a cache for resolve).

It now reads the files the game loads levels from: `scripts/settings/level_settings.lua`, each DLC's
`level_settings` in `dlc_settings.lua`, and the ones DLCs name in their own settings files, listed there as
`additional_settings.level`. On the real Content it refuses `dlc_bogenhafen_slum`, `carousel_hub` and `dlc_portals`,
in under 10 ms. Weave levels are left out: their names are put together while the game runs. `==` comparisons don't
count as definitions.

Stale levels (those of deleted or moved mods) aren't cleaned up: the user doesn't want add or sync to do it, and
remove goes by the mod's `config.json`.

## Resolve speed

The user asked (2026-12-05) for a hash-based cache for resolve. Profiling showed most of the time went to folder
listings, which stat-ed every file of every folder a reference points into; they now take the file types from
`readdir`. On a copy of Example Mission against the real Content, resolve went from about 610 ms to about 90 ms. A
cache of each file's references, keyed by size and modification time, only took that to 66 ms, so the user had it
removed.

## Not decided

- Other kinds for `vmb add`: none so far. Not units: the editor imports them straight into the mod's linked folder,
  so vmb has nothing to add (the user agreed, 2026-12-05). A level's pictures and loading screen are part of
  `vmb add level`.

## Status

- [x] The plan (2026-12-04).
- [x] `vmb add level`, in place of `vmb add-level`, and `vmb sync`, finding levels by their `world.level`.
- [x] README and help.
- [x] `config.json`, `levels.lua` and the level's files; sync reads `config.json`. Run on a copy of Example Mission and of
      the Content's `mod_tools` files: two levels got their files, `config.json`, `levels.lua`, the mod's files and the
      Content's entries; adding the first again kept everything; `vmb sync` after it changed nothing; and after
      `levels.lua` and a Content terror events file were deleted, it made exactly those two again.
- [x] `vmb remove level`, tested on copies of Example Mission and of the Content's `mod_tools` files: removing
      `example_level1` took out exactly what `vmb add level` had put in and kept its folder; removing it again was an
      error; adding it back gave the same files as before.
- [x] Tomes listed by `vmb sync` once they exist, with a warning for a level without one. Tested on copies of Example
      Mission and the Content: a warning without `world.tome`; with one, `tome` in both packages; nothing on a second
      sync; `vmb remove level` took it out of the mod's package with the level.
- [x] The `wwise/<mod_name>` junction. Tested on copies of Example Mission and the Content: no junction without the
      mod's folder; with it, linked, and the Content's folder shows the mod's files; nothing on a second sync; a real folder
      in its place is an error.
- [x] `vmb refresh`, tested with ToolCenter's running compile server on Example Mission: after refresh, the next compile
      compiled a new Lua file in the level's folder (with the 9 packages that list the folder), and after another refresh, the
      same file edited.
- [x] `vmb watch` with `watch_actions`. Tested on Example Mission with `--actions resolve,sync,build,refresh`: a new file
      in the level's folder, then its removal, each ran the actions once (a write during a run queued one more), with no run
      set off by the actions themselves; an unknown action is an error.
- [x] Stopping after a failed action, waiting for writes, and ignoring the editor's files, tested on Example Mission: a
      broken `config.json` made sync fail and stopped build and refresh; a `.umbrascene` written and removed started
      nothing; a file written in three parts a second apart ran the actions once, 2.5 seconds after the last part. Neither
      a build (compiling or not) nor a sync writes into the watched folder. Open: in the run with build, two more no-op runs
      (about 1.3 seconds each) came than the changes account for, and their cause wasn't found.
- [x] `vmb add level` resolves the mod's sources. Tested on Example Mission with its `sources.txt` moved away: adding a
      level made the list again, the same 108 files, and `vmb remove level` took the level out again.
- [x] The level statistics for ToolCenter runs. Tested on copies of Example Mission and the Content: sync made the file,
      the DLC settings entry and the package entry, a second sync changed nothing, and `vmb remove level` took the level's
      line out. The user won Example Mission from ToolCenter and the level finished (2026-12-05).
- [x] `resolve` settings, tested on Example Mission: ignoring `environment/**` left out its 21 environment files;
      including a horse cadaver and `units/props/armory/*.unit` took them and what they refer to; a setting that isn't a
      list is an error.
- [x] `vmb create` making `config.json`: `vmb create vmb_create_test` made it with empty `levels` and `resolve`.
- [x] EJS templates. Adding a level to a copy of Example Mission and the Content, and adding the line to a copy of its
      script, gave byte for byte what the code before them gave; the packaged vmb.exe's sync of Example Mission rendered
      `levels.lua` and the statistics file and changed nothing.
- [x] Node 26 and pnpm: vmb runs on Node 26, installed with pnpm 12. pnpm 12 reads its settings from
      `pnpm-workspace.yaml`, not `.npmrc`: `nodeLinker: hoisted`, and `allowBuilds` lets esbuild's install script run
      (pkg uses esbuild) but not es5-ext's, which only prints a message. On Node 26 the compiler and the uploader failed to
      start (`spawn stingray_win64_dev_x64.exe ENOENT`): Node no longer looks for a program in the folder `cwd` sets, so
      both are started by their full paths. `resolve`, `sync`, `watch`, `info` and a build of Example Mission work.
      A build prints Node's `DEP0180` warning, from gulp-rename 1's copies of vinyl files; it doesn't stop anything.
- [x] vmb.exe built with `@yao-pkg/pkg` for Node 26 (`pnpm exe`): its `resolve`, `sync` and a build of Example Mission
      work.
- [x] Unit tests: 34, passing with `pnpm test` in under a second.
- [x] MIT license (the user asked, 2026-12-05), in place of CC0, which let anyone relicense the code.
- [x] Dependencies updated (the user asked, 2026-12-05). Replaced by what Node 26 has: `@octetstream/promisify` by
      `util.promisify`, `del` by reading the folder and unlinking, and `opn` (deprecated; its successor `open` is ESM-only)
      by url.dll's handler through rundll32, in `src/lib/open_url.js`. The release build is `build.js` instead of gulp,
      as `gulp-vinyl-zip` is deprecated: it runs pkg and zips with `archiver` 8. Updated to their
      latest: ejs 7, glob-watcher 6, gulp-rename 2 (no more `DEP0180` warning), gulp-replace 1, merge-stream 2, vinyl-fs 4.
      Tests, `resolve`, `sync`, `watch`, a build of Example Mission, `pnpm build` and the exe work. Not run: opening a URL,
      which `create`, `publish`, `upload`, `open` and `help <command>` do.
- [x] ES modules and modern code style, in `src`. The tests, `resolve`, `sync`, `refresh`, `info`, `watch`, `config`,
      a build of Example Mission and `create` work from source, and the exe builds Example Mission. Three bugs from the two
      changes before it were found and fixed with it:
  - Builds since the dependency update copied the `.mod` and `.stream` files but no bundle, to the mod's bundle folder
    and the Workshop folder: `merge-stream` dropped `vinyl-fs` 4's files, which are `streamx` streams. The files are
    copied with `fs` now, and `merge-stream` is gone.
  - Since Node 26, the uploader got its own path split at the spaces of `Program Files (x86)` ("invalid parameter:
    files"), so `create`, `publish` and `upload` failed: vmb passed its arguments verbatim, unquoted. The uploader and
    the compiler get their arguments one by one now, which Node quotes.
  - `vmb upload --open` called the flag instead of the URL opener after the rename of `opn`.
- [x] The pre-release workflow: pushing the 2.0.0-alpha3 tag published "VMB v2.0.0-alpha3" as a pre-release, with
      `vmb-2.0.0-alpha3.zip`, whose vmb.exe runs (2026-12-05).
- [x] ESLint: `pnpm lint` passes. What it found was fixed: empty catch blocks say why they're empty, rethrown errors
      keep their cause, needless escapes in two regular expressions, and two variables that were never reassigned.
- [x] Prettier: everything it formats was formatted with it, and `pnpm format:check`, `pnpm lint` and the tests pass.
- [x] Minimist and Markdown formatted and minimist linted; minimist still reads `--no-build` as `no-build`. Comments
      rewritten; `pnpm format:check`, `pnpm lint` and the tests pass.
- [x] `editor_requires.lua` made by `vmb add level` and `vmb sync`, covered by a unit test. Not yet tried by the mod
      dev whose path generation failed.
- [x] The pre-release workflow published "VMB v2.0.0-alpha4" (2026-12-05), after `.gitattributes` made checkouts LF:
      the Windows runner checked files out as CRLF, and `pnpm format:check` failed on every file. The workflows use
      actions that run on Node 24.
- [x] Binary files copied with `vinyl-fs` keep their bytes: since the dependency update, `vinyl-fs` 4 read and wrote
      every file as UTF-8, so `vmb create` mangled the template's `item_preview.png` (found in test_level_123, made with
      alpha4), and `publish` and `build --source` would mangle binaries too. They pass `encoding: false` now; a unit
      test checks `create` and the preview copy.
- [x] Docs in `docs`, printed by `vmb help` from source and from the exe; the wiki workflow's push steps work against
      an empty repo and an up-to-date one (run locally).
- [ ] vmb's own Content files tried in ToolCenter: compile, the level editor, and a level that plays and finishes.
- [ ] The wiki workflow run on GitHub, against the user's private repo, once `WIKI_REPO` and `WIKI_TOKEN` are set.
- [ ] Built and played: a level added this way, built with `vmb build`, on the map in the game, and in an editor test
      run with its terror events.
- [x] The plan for `vmb add soundbank` (2026-12-05).
- [x] `vmb add soundbank` and `vmb remove soundbank`, with 9 unit tests. Tested with the SDK's exporter on a copy of
      Example Mission and a small Content, with Red Moon Inn's generated music bank: it wrote the four files, the same
      bank as Red Moon Inn's, listed it in both packages and linked `wwise/example_level`. Adding it again gave the same
      files. Over an older bank with a `project` metadata and a stream, it replaced the bank and deleted both. Without
      a bank name it took the file's name; remove took that bank's files and entries out and left the other bank's.
- [x] Banks listed in `config.json`'s `soundbanks`: add, remove and sync go by it, not by the mod's `.wwise_dep` files.
      10 unit tests.
- [x] Each bank's file kept in `config.json`, and `vmb add soundbank` without a file exports banks again from it.
- [ ] A bank added this way, built, and heard in the game and in a ToolCenter test run.
- [x] Tasks return only their exit code, and `vmb.js` sets `process.exitCode` instead of calling `process.exit` (the
      user asked, 2026-12-06). The `finished` flag came from 1.x: `finished: true` force-exited every command, and
      `finished: false` kept `vmb watch` and `vmb config` from being cut off. Run from source on scratch copies, each
      of `--version`, `help`, an unknown command, `info`, `resolve`, `sync`, `add` and `remove` (level and sound bank),
      `config` and `build` exited by itself with its code, and `watch` kept running until stopped. `create`, `upload`,
      `publish` and `open` weren't run, since they upload or open a browser. The uploader, compiler and registry
      lookup are awaited until they close, and the URL opener lets go of its process, so they end with their work.
- [x] The version is only in `package.json` (the user asked, 2026-12-06). `vmb --version`, `vmb help` and `build.js`
      import it from there. `src/version.js` was a copy from 1.x that only `pnpm build` rewrote, so it went stale. pkg
      packs `package.json` into vmb.exe: the exe prints the version from a folder without one.
- [x] 2.0.0-alpha6 published as a pre-release by the workflow (2026-12-06).
- [x] `-g` and `--game` are taken again, deprecated (the user asked, 2026-12-06). Vermintide-Mod-Setup's batch files
      pass `-g <game number>`, which vmb 2 refused as an unknown flag. `-g 1` is an error that points to vmb 1.9.1, the
      last vmb that made Vermintide 1 mods; any other value prints a warning to leave it out, and the command runs.
      2 unit tests.
- [x] The default `fallback_tools_dir` is `Vermintide 2 SDK`, the folder Steam installs the SDK in. It was 1.x's
      `Vermintide 2 Modding Tools`, which doesn't exist, so `--use-fallback` and a failed registry lookup couldn't find
      the SDK. With `--use-fallback` and no `fallback_tools_dir` in `.vmbrc`, a copy of Example Mission built.
- [x] A vmb 1 `.vmbrc` is migrated when it's read, where a missing one gets the defaults (the user asked, 2026-12-06).
      vmb 1 kept some settings once per game (`game_id1`, `game_id2`, and so on) and picked one with `game`. The
      migration drops `game` and every `<key>1`. A `<key>2` moves to `<key>`, unless `<key>` is set (vmb 2's
      `vmb config` wrote those), it isn't a vmb 2 setting (`bundle_extension`, `use_new_format`), or it still holds vmb
      1's default for the SDK folder, which was wrong. The file is written back and vmb prints what changed. Reading an
      object instead of a file no longer leaves later file reads looking for `[object Object]`.
- [x] The plan for `vmb update` and the update notice (2026-12-06).
- [x] `vmb update [--pre]`, in `src/tools/updater.js`, with unit tests for the version order (alpha10 after alpha6),
      picking the release, the zip and digest checks, extracting, replacing whole folders, rolling back a failed
      replace, the next free `.old` name and the startup cleanup.
- [x] The once-a-day update notice, with unit tests for the day file, a failed check, an aborted check, a full release
      not hearing about pre-releases, and watch's later notice.
- [x] An update tried from an older exe to the newest pre-release (2026-12-06). An exe built as 2.0.0-alpha5, in a
      scratch folder with a `.template` and a mod: `vmb update` said it was up to date and that alpha6 is out with
      `--pre`; `vmb update --pre` downloaded the real alpha6 release in 18 seconds and replaced everything. The old
      `.template` file was gone, the mod was kept, and the new exe printed `2.0.0-alpha6`. The running exe was left as
      `vmb.exe.old`, and a new build started in that folder deleted it. Its `build` printed the notice and wrote the
      day; a second build that day didn't check; `vmb watch` printed the notice after it started. Not tried: a folder
      vmb can't write to.
- [x] The plan for the level's default pictures: the big one, the small one and the loading screen (2026-12-05).
- [x] The default pictures made by `vmb add level`, with 2 unit tests. Added a level to a copy of Example Mission and
      the Content's files: it made the three PNGs, textures and materials, the five fields and the package entries, and
      the copy built with the SDK.
- [x] `resources/` with the level picture's mask and the loading screen's fades, in the release zip. Checked against
      Well Watch's pictures: the fades over its source screenshot give its loading screen to within 16/255. Its map
      picture is 180 by 180, the 168 octagon with a 6 pixel transparent border; the mask and the default stay at the
      game's 168 (the user's choice, 2026-12-05).
- [ ] A level with the default pictures, then with its PNGs replaced, built and seen on the map, in the lobby browser
      and on the loading screen in the game.
- [x] The plan for explicit defaults in a new level's files (2026-12-06).
- [x] Explicit defaults in `level_settings.lua` and `level.lua`, with a unit test. Each comment was checked against the
      game's code. A level added to a copy of Example Mission built with the SDK, which compiles its Lua files.

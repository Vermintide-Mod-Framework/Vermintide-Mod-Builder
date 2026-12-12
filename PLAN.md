# Plan

The levels package, the `.package` parser and the mod's `packages` list are done. Their decisions are in AGENTS.md.

The mod's own package loads immediately, at game start. `levels.package` loads late, with the levels. Externalizing
only decides whether `levels.package` leaves out what the game already has.

## Sound banks the levels use

A level names sound events, like `"Play_ambience_magnus_exterior_blend"`, never a bank. The scan only follows resource
paths, so it never finds the banks. The mini missions list 21 game banks in their own package by hand, so they load
immediately.

- The Content's `wwise/project.wwise_metadata` lists each bank's events (`banks = { <bank> = { events = [...] } }`).
- When the scan for `levels.package` finds a string that's an event name, it follows it to the bank that has the event,
  like any other dependency. The bank brings its metadata and streams.
- A bank the mod's own package lists stays immediate, as anything listed there does.
- With externalizing on, banks the game already has loaded are left out like anything else.
- The mod's own banks are found the same way. Their `.wwise_metadata` lists events in the same format.
- The mini missions: the 21 banks leave their own package, and sync picks up the ones the levels use.
- The Red Moon Inn: its music leaves its own package. The inn level plays `Play_red_moon_inn_music` itself.

## Escape hatches

What a modder can do when sync gets the levels package wrong. Docs: one section in Command-Sync that lists them all.

- Load something immediately: list it in the mod's own package. Sync leaves it out of `levels.package`. (Exists.)
- Load something late that the scan can't find, like a unit or a sound the mod's scripts use during a level:
  `config.json` gets `"levels_package": []`, resource paths that sync adds to `levels.package` and follows like a
  level. (New.)
- Don't bundle something the game loads anyway: `resolve.ignore`. Sync stops at it in both scans. (Exists.)
- Load a whole game package with the levels: `packages` in `config.json`. (Exists.)
- Bundle everything the levels use: turn off `externalize_dependencies`, or run sync with `--no-externalize`.
  (Exists.)

## Status

- [ ] The scan follows event names to their banks.
- [ ] `levels_package` in `config.json`.
- [ ] The escape hatch section in Command-Sync, tests and docs.
- [ ] The mini missions and the Red Moon Inn: banks out of their own packages.

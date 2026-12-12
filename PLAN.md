# Plan

The levels package, the `.package` parser, the mod's `packages` list, the sound bank lookup, `vmb link` and the rename
to `vmb generate` are done. Their decisions are in AGENTS.md.

## A faster generate

Generate takes 16 s for the inn and 30 s for the mini missions. A CPU profile (2026-12-12) shows almost all of it is
the file system, in two places.

- Finding the sound metadata: 12.4 s for both. To find the few `.wwise_metadata` files, the lookup walks the whole
  `wwise` folder of the Content, about 2,500 files, with a `stat` for each. It does that three times per generate: for
  the levels, for the mod's own package and for `sources.txt`.
- Reading files: 10.7 s for the mini missions, 9.7 s of it opening files. The same three scans read many of the same
  levels, units and materials.

The changes:

- The metadata files are only looked for where they are: `wwise/*.wwise_metadata` at the top of each source folder,
  like the Content's `wwise/project.wwise_metadata`, and the mod's own `wwise/<mod>`. No walk, no `stat` per file.
- The sound events are read once per run, and again only when a metadata file changes.
- One cache per generate holds what each file names and each folder's listing. The three scans share it, so each file
  is read once and each folder listed once.
- Not now: keeping that cache between watch runs, and rereading only files whose time changed. Measure first.
- Measure the inn and the mini missions again after each change.

## Status

- [x] The metadata lookup without the walk, read once per run.
- [x] One cache for the three scans.
- [x] Measured again: the inn 15.8 s to 2.9 s, the mini missions 30.2 s to 9.4 s, the two small level mods about 8 s
      to under 0.5 s. The files generate writes came out the same.

# Plan

The levels package, the `.package` parser, the mod's `packages` list and the sound bank lookup are done. Their
decisions are in AGENTS.md.

## Relinking at once in watch

Toolcenter only compiles a level saved in the editor once the mod's junction in the Content is made again. Watch does
that in sync, which waits for the sync scan (17 s for the inn, 35 s for the mini missions) and any build before it.

- On every change, watch makes the mod's junctions again at once: `levels/<mod>`, and `wwise/<mod>` if the mod has it.
  Only for a mod with levels in `config.json`, with the Content installed.
- Then it queues sync and build, as today.
- The relink is a step of its own, not part of sync, so it runs with `--no-sync` too.
- It doesn't clash with sync or build. Build compiles from its own staging copy, and sync's Content writes go to vmb's
  own files and the level packages, not the junctions.
- Limit: sync's other Content writes, like a new tome in a level's Content package, still come with the full sync.
- Docs: Command-Watch. AGENTS.md: the watch decisions.
- `vmb link [<mod_name1> <mod_name2>...]` does the same on its own, with the same function, and nothing else. Without
  names, it links every mod with levels in `config.json`, as sync does. It's for after moving a mod or the repo, and
  for making Toolcenter compile a saved level without watch. It needs the Content.
- `vmb link` needs its flags in `src/flags.js`, a usage line in help, a docs page and a line in Home.md.

## Sync becomes generate

With linking in `vmb link`, what's left of sync writes the files vmb keeps, in the mod and in the Content.

- `vmb sync` is `vmb generate`. Watch's `--no-sync` and `--no-initial-sync` are `--no-generate` and
  `--no-initial-generate`. `config.json`'s `sync` section is `generate`.
- Generate no longer makes the links. Watch makes them at start and on every change, `vmb add level` for a new level,
  and `vmb link` on its own.
- `vmb info` says which of link and generate adds back what a level is missing in the Content.

## Status

- [x] Watch relinks a changed mod at once, then queues generate and build.
- [x] Tests and docs.
- [x] `vmb link`, with its help, docs page and tests.
- [x] Sync is generate, and generate no longer makes the links.

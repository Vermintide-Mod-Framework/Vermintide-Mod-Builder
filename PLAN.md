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

## Status

- [x] Watch relinks a changed mod at once, then queues sync and build.
- [x] Tests and docs.

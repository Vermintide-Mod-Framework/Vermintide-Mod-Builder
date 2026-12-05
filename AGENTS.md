# Working on vmb

vmb is a Windows CLI for making, building and uploading Vermintide 2 mods. It also sets up mods' levels in the Modding
Tools Content, so the level editor can work on them.

## Setup and checks

It needs Node.js 26 and pnpm.

    pnpm install
    pnpm format
    pnpm lint
    pnpm test

Run all three checks before every commit. The workflows run them too. `pnpm exe` builds `vmb.exe`, and `pnpm build`
builds it with the release zip.

The tests don't need the game, the SDK or Steam. They work on temporary folders with a stand-in Content. Add tests for
new behaviour in `tests/`.

## Layout

- `vmb.js` starts `src/vmb.js`, which reads the command line and runs a task.
- `src/tasks/` has one file per command.
- `src/tools/` has the work the commands share: building, resolving sources, levels, the Content setup.
- `src/modules/` holds the settings: `cl` for the command line, `config` for `.vmbrc`, `cfg` for a mod's `itemV2.cfg`.
- `src/flags.js` declares every flag each command takes. A flag that isn't there is an error.
- `embedded/templates/` has the EJS templates for the files vmb writes. pkg packs `embedded` into the exe.
- `docs/` has the wiki pages. `vmb help <command>` prints them.
- `PLAN.md` records the design and every requirement.

## Code

- ES modules, with `.js` in relative imports and `node:` before Node's own modules.
- Prettier formats the code. Don't format by hand against it.
- The settings modules are set up once by `vmb()`. Code reads folders and settings from them. Don't pass folders
  through function arguments. Functions about a mod take the mod's name.
- Don't add migration code between alpha versions.
- In the Content, vmb keeps its setup in files of its own. It only adds two hooks to Steam's files: an entry in
  `scripts/settings/dlc_settings.lua` and one in `resource_packages/boot_assets.package`.
- `vmb remove` goes by `config.json`. `add` and `sync` don't clean anything up.
- Output goes through `src/print.js`: `print.log`, `print.warn` and `print.error`, never `console` directly.
- A task returns its exit code. vmb never calls `process.exit`: Node exits once nothing is left running, so a command
  must not leave a process, timer or watcher open. `vmb watch` keeps running through its watchers.

## A new command or flag

Add the flags to `src/flags.js`, the usage line to `src/tasks/help.js`, and a page to `docs/`. Update the README if it
covers the area, and `PLAN.md`.

## Writing

This covers comments, docs, the README, commit messages and everything vmb prints.

- Use short, plain sentences. Don't chain phrases with commas and colons.
- A message to the user says what to do and why. Don't print statements that don't help the user act.
- Comments say what the code does or why, in a line or two.
- Don't give a reason you haven't checked.
- The README and the docs explain how things work. They don't list what vmb currently has.

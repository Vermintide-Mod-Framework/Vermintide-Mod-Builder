<img align="right" alt="Vermintide Mod Builder" src="./logo/256.png">

# Vermintide Mod Builder

A Windows CLI program created to ease the ever-growing pain of creating, building and uploading mods for Vermintide 2.

Made in [Node.js](https://nodejs.org/en/). Compiled with [pkg](https://github.com/yao-pkg/pkg).

> [!NOTE]
> For Vermintide 1 support see [VMB v1](https://github.com/Vermintide-Mod-Framework/Vermintide-Mod-Builder/tree/1.9.1).

## Prerequisites

1. Vermintide Modding Tools must be installed. Look for these in the Tools section of your Steam library:
   1. **Warhammer: Vermintide 2 - Modding Tools** - required
   2. **Warhammer: Vermintide 2 - Modding Tools Content** - optional, install it if you want to have access to the game's content and not just scripts
2. Steam must be running for creating, publishing and uploading mods.
3. Subscribe to [Vermintide Mod Framework](https://steamcommunity.com/sharedfiles/filedetails/?id=1369573612) and [Custom Missions Support](https://steamcommunity.com/sharedfiles/filedetails/?id=3848240563) on Steam workshop and make sure that they are listed first in the mod list within the launcher, in this order.

## Quickstart Guide

1. Download and export **[the latest release](https://github.com/Vermintide-Mod-Framework/Vermintide-Mod-Builder/releases/latest)**.
2. Run `vmb create <mod_name>` to create a new mod in the `mods` folder and then open a steam workshop page.
3. Subscribe to the mod in order for the game to recognize it.
4. The main functionality of your mod should be added to `<mod_name>/scripts/mods/<mod_name>/<mod_name>.lua`.
5. To add a new mission, run `vmb add level <mod_name> <level_name>`. This requires Modding Tools Content.
6. To build the mod, run `vmb build <mod_name>`.
7. To upload an updated version of your mod, run `vmb upload <mod_name>`.
8. To re-publish a mod if you deleted it from the workshop, run `vmb publish <mod_name>`. You'll need to delete the `published_id` line from the mod's .cfg file when re-publishing.

## Usage

    vmb <command> [command-specific params]

See **[wiki](https://github.com/Vermintide-Mod-Framework/Vermintide-Mod-Builder/wiki)** or `vmb help <command>`.

## Development

This section is about the development of VMB itself. For mod development documentation, see [https://vmf-docs.verminti.de/](https://vmf-docs.verminti.de/).

### Formatting and Linting

    pnpm format
    pnpm lint

Prettier formats the code (`.prettierrc.json`) and ESLint checks it (`eslint.config.js`). `pnpm lint:fix` fixes what it can. The workflows check both before running the tests.

### Tests

    pnpm test

Runs the unit tests in `tests`. They don't need the game, the Modding Tools or Steam.

    pnpm test:steam

Runs end-to-end tests with real Modding Tools and Steam, creating a workshop item in the process.

### Building the Executable

It needs Node.js 26 and [pnpm](https://pnpm.io/).

    pnpm install
    pnpm build

Alongside the executable, a zip archive will be created with template, resources and mods folders included. `pnpm exe` builds only the executable.

### Releasing

To publish a release, set `version` in `package.json` (e.g. `2.0.0`, or `2.0.0-alpha3` for a pre-release), commit, then tag the commit with the same version and push the tag:

    git tag 2.0.0
    git push origin 2.0.0

The workflow will fail if the tag isn't the version in `package.json`.

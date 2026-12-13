<img align="right" alt="Vermintide Mod Builder" src="./logo/256.png">

# Vermintide Mod Builder

A Windows CLI program created to ease the ever-growing pain of creating, building and uploading mods for Vermintide 2.

Made in [Node.js](https://nodejs.org/en/). Compiled with [pkg](https://github.com/yao-pkg/pkg).

> [!NOTE]
> For Vermintide 1 support see [VMB v1](https://github.com/Vermintide-Mod-Framework/Vermintide-Mod-Builder/tree/1.9.1).

## Prerequisites

1. Vermintide Modding Tools must be installed. Look for these in the Tools section of your Steam library:
   1. **Warhammer: Vermintide 2 - Modding Tools** - required
   2. **Warhammer: Vermintide 2 - Modding Tools Content** - optional, install it if you want to have access to the game's assets and not just scripts
2. Steam must be running for creating, publishing and uploading mods.
3. Subscribe to [Vermintide Mod Framework](https://steamcommunity.com/sharedfiles/filedetails/?id=1369573612) and [Custom Missions Support](https://steamcommunity.com/sharedfiles/filedetails/?id=3848240563) on Steam workshop and make sure that they are listed first in the mod list within the launcher, in this order.

## Quickstart Guide

1. Download and extract **[the latest release](https://github.com/Vermintide-Mod-Framework/Vermintide-Mod-Builder/releases/tag/2.0.0-alpha17)**.
2. Run `vmb create <mod_name>` to create a new mod in the `mods` folder and then open its steam workshop page.
3. Subscribe to the mod in order for the game to recognize it, then enable it in the launcher.
4. The main functionality of your mod should be added to `<mod_name>/scripts/mods/<mod_name>/<mod_name>.lua`.
5. To add a new mission, run `vmb add level <mod_name> <level_name>`. This requires Modding Tools Content. Edit the level in Toolcenter.
6. To build the mod, run `vmb build <mod_name>`. If the mod uses the game's assets or has levels, run `vmb generate <mod_name>` first. When working on missions, run `vmb watch <mod_name>` instead, which does both and keeps the mod synchronized with Toolcenter while you're working on it.
7. To upload an updated version of your mod, run `vmb upload <mod_name>`.
8. To re-publish a mod if you deleted it from the workshop, run `vmb publish <mod_name>`. You'll need to delete the `published_id` line from the mod's .cfg file when re-publishing.

## How Things Fit Together

VMB exists to tie together a few disparate pieces that make modding in Vermintide 2 possible:

- **Steam Workshop** holds your mod's item. `vmb create` and `vmb publish` make the item, and `vmb upload` uploads a new version.
- **The game** loads the mods you're subscribed to on the Steam Workshop. The game's launcher lets you choose which mods to enable and in what order.
- **Vermintide Mod Framework (VMF)** is a mod that your mods are built on. It has to be first in the mod list.
- **Custom Missions Support** is a mod that puts missions from your mods on the map. It goes after VMF and before other mods.
- **Modding Tools** house the compiler that creates bundles the game can recognize. `vmb build` builds your mods using the compiler. Then it copies the bundles to their Workshop folders, so you can try them in the game before uploading.
- **Modding Tools Content** has the source files of the game's assets, like its units, textures, levels, etc. **It is a complete copy of the game, separate from the one the mods work in.** To use the game's assets, `vmb generate` lists the ones your mod uses, and `vmb build` bundles them with the mod. **By default, the assets are bundled - they are not reused from the game.** With `externalize` in the `dependencies` section of `config.json`, the assets the game already has loaded are not bundled with the mod's levels. See [generate](https://github.com/Vermintide-Mod-Framework/Vermintide-Mod-Builder/wiki/Command-Generate).
- **Toolcenter** and all of its tools (level editor, unit editor, etc.) live in Modding Tools but work inside the Content. `vmb add level` links your mod's levels into it, so you can edit them and run them there, and `vmb watch` keeps the link alive while you work on the level. **Toolcenter runs the game without mods**.

## Usage

    vmb <command> [command-specific params]

See **[wiki](https://github.com/Vermintide-Mod-Framework/Vermintide-Mod-Builder/wiki)** or `vmb help <command>`.

## Development

This section is about the development of VMB itself. For mod development documentation, see [https://vmf-docs.verminti.de/](https://vmf-docs.verminti.de/).

### Formatting and Linting

    pnpm format
    pnpm lint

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

import * as print from '../print.js';

import * as cl from '../modules/cl.js';

import * as levelAdder from './level_adder.js';
import * as levelsPackage from './levels_package.js';
import * as modConfig from './mod_config.js';
import * as modPaths from './mod_paths.js';
import * as modTools from './mod_tools.js';
import * as sources from './sources.js';

// Writes a mod's levels.lua and levels.package when they change, and sources.txt if dependencies.bundle is on. Deletes a
// levels.package left from levels that are gone. Sets up the levels in the Content if it's installed. Returns a list of
// messages.
export async function generateMod(modName) {
    print.log(`\nGenerating ${modName}`);
    const start = Date.now();
    const cache = sources.newScanCache();
    const bundle = modConfig.bundle(modName);
    const externalize = externalizeFlag() ?? modConfig.externalize(modName);
    const hasContent = !!(await modTools.findContentDir());
    const { levelNames, done } = levelAdder.generateLevels(modName, hasContent);

    if (levelNames.length > 0) {
        const result = await levelsPackage.write(modName, externalize, cache);

        if (result.changed) {
            done.push(`Updated "${result.file}"`);
        }

        for (const name of result.missingPackages ?? []) {
            done.push(`The game has no package "${name}". Fix its name in "${modConfig.filePath(modName)}".`);
        }

        // A game package's tome conflicts with the level's own
        for (const { name, tome } of hasContent ? levelsPackage.gamePackageTomes(modName) : []) {
            print.warn(
                `"${name}" in "${modConfig.filePath(modName)}" loads the Umbra tome of "${tome}", ` +
                    "which conflicts with the level's own tome. Take it out of packages and bundle what the levels " +
                    'use from it with the mod, or list a game package that has the same resources and no tome.'
            );
        }
    } else if (levelsPackage.remove(modName)) {
        done.push(`Deleted "${modPaths.levelsPackage(modName)}"`);
    }

    if (bundle) {
        const { listFile, count, changed, unchecked } = await sources.write(modName, cache);

        if (changed) {
            done.push(`Listed ${count} ${count === 1 ? 'file' : 'files'} from the game's sources in "${listFile}"`);
        }

        if (unchecked > 0) {
            done.push(`Install the Modding Tools Content from Steam to check the game files in "${listFile}".`);
        }
    }

    if (!hasContent && levelNames.length > 0) {
        done.push(`Install the Modding Tools Content from Steam to edit ${modName}'s levels.`);
    }

    done.push(`Generated ${modName} in ${((Date.now() - start) / 1000).toFixed(2)}s`);
    return done;
}

// true with --externalize, false with --no-externalize, undefined without either
export function externalizeFlag() {
    const on = cl.get('externalize');
    const off = cl.get('no-externalize');

    if (on && off) {
        throw new Error('Give either --externalize or --no-externalize.');
    }

    return on ? true : off ? false : undefined;
}

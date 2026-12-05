import * as print from '../print.js';

import * as cl from '../modules/cl.js';

import * as modTools from '../tools/mod_tools.js';
import * as levelAdder from '../tools/level_adder.js';

// vmb sync [mod_names]: rewrites levels.lua and re-adds anything missing in the Content. Without mod names, syncs
// every mod that has levels.
export default async function taskSync() {
    let exitCode = 0;
    const named = cl.getPlainArgs().length > 0;

    const modNames = await modTools.getModNames();
    if (modNames.length === 0) {
        console.log(`No mods to sync`);
        return { exitCode, finished: true };
    }

    try {
        await modTools.getContentDir();
    } catch (contentError) {
        print.error(contentError);
        return { exitCode: 1, finished: true };
    }

    for (const { modName, error } of await modTools.validateModNames(modNames, false)) {
        if (error) {
            print.error(error);
            exitCode = 1;
            continue;
        }

        try {
            const { levelNames, done } = levelAdder.syncLevels(modName);

            if (levelNames.length === 0) {
                if (named) {
                    console.log(`${modName} has no levels. Add one with vmb add level ${modName} <level_name>.`);
                }
                continue;
            }

            done.forEach(line => console.log(line));
            console.log(done.length === 0 ? `${modName}: nothing to sync` : `${modName}: synced`);
        } catch (syncError) {
            print.error(syncError);
            exitCode = 1;
        }
    }

    return { exitCode, finished: true };
}

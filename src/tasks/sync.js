import * as print from '../print.js';

import * as cl from '../modules/cl.js';

import * as modTools from '../tools/mod_tools.js';
import * as levelAdder from '../tools/level_adder.js';

// Rewrites levels.lua, makes the links again and re-adds anything missing in the Content.
// Without mod names, syncs every mod that has levels.
export default async function taskSync() {
    let exitCode = 0;
    const named = cl.getPlainArgs().length > 0;

    const modNames = await modTools.getModNames();
    if (modNames.length === 0) {
        print.log(`No mods to sync`);
        return exitCode;
    }

    // Sync sets up the Content, so without it there's nothing to do
    if (!(await modTools.findContentDir())) {
        print.log('Modding Tools Content not found, so there is nothing to sync');
        return exitCode;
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
                    print.log(`${modName} has no levels. Add one with vmb add level ${modName} <level_name>.`);
                }
                continue;
            }

            done.forEach(line => print.log(line));
            print.log(`${modName}: synced`);
        } catch (syncError) {
            print.error(syncError);
            exitCode = 1;
        }
    }

    return exitCode;
}

import * as print from '../print.js';

import * as modTools from '../tools/mod_tools.js';
import * as modSync from '../tools/mod_sync.js';

// Writes each mod's sources.txt, levels.lua and levels.package, and sets up its levels in the Content.
// Without mod names, syncs every mod.
export default async function taskSync() {
    let exitCode = 0;

    const modNames = await modTools.getModNames();
    if (modNames.length === 0) {
        print.log(`No mods to sync`);
        return exitCode;
    }

    try {
        modSync.externalizeFlag();
    } catch (error) {
        print.error(error);
        return 1;
    }

    if (!(await modTools.findContentDir())) {
        print.log(
            'Modding Tools Content not found. Sync only searches source_dirs and sets up no levels for the level editor. ' +
                "Files in sources.txt that aren't in source_dirs stay listed."
        );
    }

    for (const { modName, error } of await modTools.validateModNames(modNames, false)) {
        if (error) {
            print.error(error);
            exitCode = 1;
            continue;
        }

        try {
            (await modSync.syncMod(modName)).forEach(line => print.log(line));
            print.log(`${modName}: synced`);
        } catch (syncError) {
            print.error(syncError);
            exitCode = 1;
        }
    }

    return exitCode;
}

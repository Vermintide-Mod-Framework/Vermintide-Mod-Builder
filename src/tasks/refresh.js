import * as print from '../print.js';

import * as cl from '../modules/cl.js';

import * as modTools from '../tools/mod_tools.js';
import * as levelAdder from '../tools/level_adder.js';

// vmb refresh [mod_names]: makes ToolCenter's compiler notice changes in the mods' linked folders. Without mod names,
// refreshes every mod the Content links to.
export default async function taskRefresh() {
    let exitCode = 0;
    let refreshed = false;
    const named = cl.getPlainArgs().length > 0;

    const modNames = await modTools.getModNames();
    if (modNames.length === 0) {
        console.log(`No mods to refresh`);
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
            // For all mods, only the links the Content already has, so mods that were never set up aren't linked
            const done = levelAdder.refreshLinks(modName, !named);

            if (done.length === 0 && named) {
                console.log(`${modName} has no levels/${modName} or wwise/${modName} folder to link.`);
            }

            done.forEach(line => console.log(line));
            refreshed ||= done.length > 0;
        } catch (refreshError) {
            print.error(refreshError);
            exitCode = 1;
        }
    }

    if (refreshed) {
        console.log('Compile in ToolCenter to pick up the changes.');
    }

    return { exitCode, finished: true };
}

import * as print from '../print.js';

import * as modTools from '../tools/mod_tools.js';
import * as builder from '../tools/builder.js';
import * as sources from '../tools/sources.js';

// vmb resolve [mod_names]: writes each mod's sources.txt
export default async function taskResolve() {
    let exitCode = 0;

    const modNames = await modTools.getModNames();
    if (modNames.length === 0) {
        console.log(`No mods to resolve`);
        return { exitCode, finished: true };
    }

    for (const { modName, modDir, error } of await modTools.validateModNames(modNames, false)) {
        if (error) {
            print.error(`\n${error}`);
            exitCode = 1;
            continue;
        }

        try {
            const { listFile, count } = await sources.resolve(modDir, await builder.getBundleDirs(modName));
            console.log(`${modName}: ${count} files from the game's sources, listed in "${listFile}"`);
        } catch (resolveError) {
            print.error(resolveError);
            exitCode = 1;
        }
    }

    return { exitCode, finished: true };
}

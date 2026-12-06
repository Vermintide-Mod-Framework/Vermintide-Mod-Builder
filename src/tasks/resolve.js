import * as print from '../print.js';

import * as modTools from '../tools/mod_tools.js';
import * as sources from '../tools/sources.js';

// Writes each mod's sources.txt
export default async function taskResolve() {
    let exitCode = 0;

    const modNames = await modTools.getModNames();
    if (modNames.length === 0) {
        print.log(`No mods to resolve`);
        return exitCode;
    }

    if (!(await modTools.findContentDir())) {
        print.log(
            'Modding Tools Content not found, so only source_dirs are searched. ' +
                "Files in sources.txt that aren't in source_dirs stay listed."
        );
    }

    for (const { modName, error } of await modTools.validateModNames(modNames, false)) {
        if (error) {
            print.error(`\n${error}`);
            exitCode = 1;
            continue;
        }

        try {
            const { listFile, count } = await sources.resolve(modName);
            print.log(`${modName}: ${count} files from the game's sources, listed in "${listFile}"`);
        } catch (resolveError) {
            print.error(resolveError);
            exitCode = 1;
        }
    }

    return exitCode;
}

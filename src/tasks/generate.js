import * as print from '../print.js';

import * as modTools from '../tools/mod_tools.js';
import * as modGenerate from '../tools/mod_generate.js';

// Writes each mod's sources.txt, levels.lua and levels.package, and sets up its levels in the Content.
// Without mod names, writes them for every mod.
export default async function taskGenerate() {
    let exitCode = 0;

    const modNames = await modTools.getModNames();
    if (modNames.length === 0) {
        print.log(`No mods to generate`);
        return exitCode;
    }

    let mods;
    try {
        mods = await modTools.validateModNames(modNames, false);
        modGenerate.externalizeFlag();
    } catch (error) {
        print.error(error);
        return 1;
    }

    for (const { modName } of mods) {
        try {
            (await modGenerate.generateMod(modName)).forEach(line => print.log(line));
        } catch (generateError) {
            print.error(generateError);
            exitCode = 1;
        }
    }

    return exitCode;
}

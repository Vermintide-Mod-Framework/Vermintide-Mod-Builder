import * as print from '../print.js';

import * as cl from '../modules/cl.js';

import * as modTools from '../tools/mod_tools.js';
import * as levelAdder from '../tools/level_adder.js';
import * as modConfig from '../tools/mod_config.js';

// Makes the mods' links in the Content again, and nothing else. Without mod names, links every mod that has levels.
export default async function taskLink() {
    let exitCode = 0;
    const named = cl.getPlainArgs().length > 0;

    const modNames = await modTools.getModNames();
    if (modNames.length === 0) {
        print.log(`No mods to link`);
        return exitCode;
    }

    try {
        await modTools.getContentDir();
    } catch (error) {
        print.error(error);
        return 1;
    }

    for (const { modName, error } of await modTools.validateModNames(modNames, false)) {
        if (error) {
            print.error(error);
            exitCode = 1;
            continue;
        }

        try {
            if (Object.keys(modConfig.read(modName).levels).length === 0) {
                if (named) {
                    print.log(`${modName} has no levels. Add one with vmb add level ${modName} <level_name>.`);
                }
                continue;
            }

            levelAdder.relinkLevels(modName).forEach(line => print.log(line));
            print.log(`Linked ${modName}`);
        } catch (linkError) {
            print.error(linkError);
            exitCode = 1;
        }
    }

    return exitCode;
}

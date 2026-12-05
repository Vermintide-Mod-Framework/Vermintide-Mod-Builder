import * as print from '../print.js';

import * as cl from '../modules/cl.js';

import * as modTools from '../tools/mod_tools.js';
import * as levelAdder from '../tools/level_adder.js';

// Writes a mod's levels.lua again, and sets the Modding Tools Content up again for the levels in its config.json:
// vmb sync <mod_name>
export default async function taskSync() {
    const [modName] = cl.getPlainArgs();

    const error = modName ? await modTools.modFolderError(modName) : 'Usage: vmb sync <mod_name>';

    if (error) {
        print.error(error);
        return { exitCode: 1, finished: true };
    }

    try {
        const contentDir = await modTools.getContentDir();
        const { levelNames, done, warnings } = levelAdder.syncLevels(contentDir, modTools.getModDir(modName), modName);

        if (levelNames.length === 0) {
            console.log(`${modName} has no levels in its config.json. vmb add level adds them there.`);
            return { exitCode: 0, finished: true };
        }

        done.forEach(line => console.log(line));

        console.log(
            `${modName}: ${levelNames.join(', ')} ` +
                (done.length > 0 ? 'set up in the Content' : 'already set up in the Content')
        );

        warnings.forEach(warning => print.warn(warning));
    } catch (syncError) {
        print.error(syncError);
        return { exitCode: 1, finished: true };
    }

    return { exitCode: 0, finished: true };
}

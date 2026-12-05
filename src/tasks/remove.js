import * as print from '../print.js';

import * as cl from '../modules/cl.js';

import * as modTools from '../tools/mod_tools.js';
import * as levelAdder from '../tools/level_adder.js';

// What vmb remove can remove from a mod, by kind
const KINDS = {
    level: removeLevel
};

const USAGE = `Usage: vmb remove <kind> <mod_name> <name>, with <kind> one of: ${Object.keys(KINDS).join(', ')}`;

// Removes something vmb add added to a mod: vmb remove <kind> <mod_name> <name>
export default async function taskRemove() {

    const [kind, modName, name] = cl.getPlainArgs();

    let error = '';
    if (!kind || !modName || !name) {
        error = USAGE;
    }
    else if (!KINDS[kind]) {
        error = `Unknown kind "${kind}". ${USAGE}`;
    }
    else {
        error = await modTools.modFolderError(modName);
    }

    if (error) {
        print.error(error);
        return { exitCode: 1, finished: true };
    }

    try {
        await KINDS[kind](modTools.getModDir(modName), modName, name);
    }
    catch (removeError) {
        print.error(removeError);
        return { exitCode: 1, finished: true };
    }

    return { exitCode: 0, finished: true };
}

// Removes a level from the mod and the Modding Tools Content. Its folder stays.
async function removeLevel(modDir, modName, levelName) {
    const contentDir = await modTools.getContentDir();

    for (const line of levelAdder.removeLevel(contentDir, modDir, modName, levelName)) {
        console.log(line);
    }
}

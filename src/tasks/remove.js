import * as print from '../print.js';

import * as cl from '../modules/cl.js';

import * as modTools from '../tools/mod_tools.js';
import * as levelAdder from '../tools/level_adder.js';

const KINDS = {
    level: removeLevel
};

// vmb remove <kind> <mod_name> <name>: undoes vmb add
export default async function taskRemove() {
    const [kind, modName, name] = cl.getPlainArgs();

    let error;
    if (!kind || !modName || !name) {
        error = 'Missing arguments. Run vmb help remove.';
    } else if (!KINDS[kind]) {
        error = `vmb remove can't remove "${kind}". Run vmb help remove.`;
    } else {
        error = await modTools.modFolderError(modName);
    }

    if (error) {
        print.error(error);
        return { exitCode: 1, finished: true };
    }

    try {
        await KINDS[kind](modTools.getModDir(modName), modName, name);
    } catch (removeError) {
        print.error(removeError);
        return { exitCode: 1, finished: true };
    }

    return { exitCode: 0, finished: true };
}

async function removeLevel(modDir, modName, levelName) {
    const contentDir = await modTools.getContentDir();

    for (const line of levelAdder.removeLevel(contentDir, modDir, modName, levelName)) {
        console.log(line);
    }
}

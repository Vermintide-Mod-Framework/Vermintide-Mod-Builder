import * as print from '../print.js';

import * as cl from '../modules/cl.js';

import * as modTools from '../tools/mod_tools.js';
import * as levelAdder from '../tools/level_adder.js';
import * as soundbank from '../tools/soundbank.js';

const KINDS = {
    level: removeLevel,
    soundbank: removeSoundbank
};

// vmb remove {level|soundbank} <mod_name> <asset_name>: undoes vmb add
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
        await KINDS[kind](modName, name);
    } catch (removeError) {
        print.error(removeError);
        return { exitCode: 1, finished: true };
    }

    return { exitCode: 0, finished: true };
}

async function removeLevel(modName, levelName) {
    await modTools.getContentDir();

    for (const line of levelAdder.removeLevel(modName, levelName)) {
        console.log(line);
    }
}

async function removeSoundbank(modName, bankName) {
    await modTools.getContentDir();

    for (const line of soundbank.removeSoundbank(modName, bankName)) {
        console.log(line);
    }
}

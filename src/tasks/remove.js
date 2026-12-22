import * as print from '../print.js';

import * as cl from '../modules/cl.js';

import * as modTools from '../tools/mod_tools.js';
import * as levelAdder from '../tools/level_adder.js';
import * as links from '../tools/links.js';
import * as modGenerate from '../tools/mod_generate.js';
import * as soundbank from '../tools/soundbank.js';

const KINDS = {
    level: removeLevel,
    soundbank: removeSoundbank,
    link: removeLink
};

// Undoes vmb add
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
        return 1;
    }

    try {
        await KINDS[kind](modName, name);
    } catch (removeError) {
        print.error(removeError);
        return 1;
    }

    return 0;
}

async function removeLevel(modName, levelName) {
    await modTools.getContentDir();

    for (const line of levelAdder.removeLevel(modName, levelName)) {
        print.log(line);
    }

    // levels.package and sources.txt follow what's left
    for (const line of await modGenerate.generateMod(modName)) {
        print.log(line);
    }
}

async function removeLink(modName, folder) {
    await modTools.getContentDir();

    for (const line of links.removeLink(modName, folder)) {
        print.log(line);
    }
}

async function removeSoundbank(modName, bankName) {
    await modTools.getContentDir();

    for (const line of soundbank.removeSoundbank(modName, bankName)) {
        print.log(line);
    }

    // levels.package and sources.txt follow what's left
    for (const line of await modGenerate.generateMod(modName)) {
        print.log(line);
    }
}

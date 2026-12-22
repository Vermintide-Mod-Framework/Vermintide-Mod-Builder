import * as print from '../print.js';

import * as cl from '../modules/cl.js';

import * as modTools from '../tools/mod_tools.js';
import * as levelAdder from '../tools/level_adder.js';
import * as links from '../tools/links.js';
import * as soundbank from '../tools/soundbank.js';
import * as modGenerate from '../tools/mod_generate.js';

// Each kind takes the plain arguments after the mod's name
const KINDS = {
    level: addLevel,
    soundbank: addSoundbank,
    link: addLink
};

export default async function taskAdd() {
    const [kind, modName, ...args] = cl.getPlainArgs();

    let error;
    if (!kind || !modName) {
        error = 'Missing arguments. Run vmb help add.';
    } else if (!KINDS[kind]) {
        error = `vmb add can't add "${kind}". Run vmb help add.`;
    } else {
        error = await modTools.modFolderError(modName);
    }

    if (error) {
        print.error(error);
        return 1;
    }

    try {
        await KINDS[kind](modName, args);
    } catch (addError) {
        print.error(addError);
        return 1;
    }

    return 0;
}

async function addLevel(modName, args) {
    if (args.length !== 1) {
        throw new Error('vmb add level takes a mod name and a level name. Run vmb help add.');
    }

    const [levelName] = args;

    if (!/^[a-z][a-z0-9_]*$/.test(levelName)) {
        throw new Error(`Level name "${levelName}" must be lower case letters, digits and _, starting with a letter`);
    }

    await modTools.getContentDir();

    for (const line of levelAdder.addLevel(modName, levelName)) {
        print.log(line);
    }

    // Generate lists the new level in levels.package. The level uses the game's skydome and environment, so it needs
    // sources.txt too.
    for (const line of await modGenerate.generateMod(modName)) {
        print.log(line);
    }

    print.log(
        `\nIn Toolcenter, open Level Editor and then open levels/${modName}/${levelName}/world. ` +
            `To run the level from Toolcenter, add -auto-host-level ${levelName} -disable-tutorial-at-start to run parameters, then Compile and Run.\n` +
            `Run vmb watch ${modName} while you work on the level. It builds the mod and makes Toolcenter compile your saves.\n` +
            `To play it in game, pick it through Custom Missions on the map. ` +
            `Make sure the Custom Missions Support mod appears before your mod in the list.`
    );
}

async function addSoundbank(modName, args) {
    if (args.length !== 1) {
        throw new Error('vmb add soundbank takes a mod name and a .bnk file. Run vmb help add.');
    }

    await soundbank.exportBanks(modName, [soundbank.bankFromFile(args[0])]);

    // levels.package gets the bank if the mod's levels play it
    for (const line of await modGenerate.generateMod(modName)) {
        print.log(line);
    }
}

async function addLink(modName, args) {
    if (args.length !== 1) {
        throw new Error('vmb add link takes a mod name and a folder. Run vmb help add.');
    }

    const [folder] = args;

    await modTools.getContentDir();

    for (const line of links.addLink(modName, folder)) {
        print.log(line);
    }

    print.log(
        `\nPut the mod's ${folder} under ${folder}/${modName} in the mod. In Toolcenter they're in ${folder}/${modName} too. ` +
            `Run vmb watch ${modName} while you work on them, so Toolcenter compiles your saves.`
    );
}

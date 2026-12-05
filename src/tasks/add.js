import * as print from '../print.js';

import * as cl from '../modules/cl.js';

import * as modTools from '../tools/mod_tools.js';
import * as levelAdder from '../tools/level_adder.js';
import * as sources from '../tools/sources.js';

const KINDS = {
    level: addLevel
};

// vmb add <kind> <mod_name> <name>
export default async function taskAdd() {
    const [kind, modName, name] = cl.getPlainArgs();

    let error;
    if (!kind || !modName || !name) {
        error = 'Missing arguments. Run vmb help add.';
    } else if (!KINDS[kind]) {
        error = `vmb add can't add "${kind}". Run vmb help add.`;
    } else {
        error = await modTools.modFolderError(modName);
    }

    if (error) {
        print.error(error);
        return { exitCode: 1, finished: true };
    }

    try {
        await KINDS[kind](modName, name);
    } catch (addError) {
        print.error(addError);
        return { exitCode: 1, finished: true };
    }

    return { exitCode: 0, finished: true };
}

async function addLevel(modName, levelName) {
    if (!/^[a-z][a-z0-9_]*$/.test(levelName)) {
        throw new Error(`Level name "${levelName}" must be lower case letters, digits and _, starting with a letter`);
    }

    await modTools.getContentDir();

    for (const line of levelAdder.addLevel(modName, levelName)) {
        console.log(line);
    }

    // The new level uses the game's skydome and environment, so it won't build without sources.txt
    const { listFile, count, changed } = await sources.resolve(modName);

    if (changed) {
        console.log(`Listed ${count} files from the game's sources in "${listFile}"`);
    }

    console.log(
        `\nIn Toolcenter, open Level Editor and then open levels/${modName}/${levelName}/world. ` +
            `To run the level from Toolcenter, add -auto-host-level ${levelName} -disable-tutorial-at-start to run parameters, then Compile and Run.\n` +
            `Run vmb watch ${modName} to build the mod and sync it with the Toolcenter.\n` +
            `To play it in game, pick it through Custom Missions on the map. ` +
            `Make sure the Custom Missions Support mod appears before your mod in the list.`
    );
}

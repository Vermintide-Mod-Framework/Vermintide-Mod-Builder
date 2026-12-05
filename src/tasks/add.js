import * as print from '../print.js';

import * as cl from '../modules/cl.js';

import * as modTools from '../tools/mod_tools.js';
import * as builder from '../tools/builder.js';
import * as levelAdder from '../tools/level_adder.js';
import * as sources from '../tools/sources.js';

// What vmb add can add to a mod, by kind
const KINDS = {
    level: addLevel
};

const USAGE = `Usage: vmb add <kind> <mod_name> <name>, with <kind> one of: ${Object.keys(KINDS).join(', ')}`;

// Adds something to a mod: vmb add <kind> <mod_name> <name>
export default async function taskAdd() {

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
    catch (addError) {
        print.error(addError);
        return { exitCode: 1, finished: true };
    }

    return { exitCode: 0, finished: true };
}

// Adds a level to the mod and sets the Modding Tools Content's level editor up to work on it
async function addLevel(modDir, modName, levelName) {

    if (!/^[a-z][a-z0-9_]*$/.test(levelName)) {
        throw new Error(`Level name "${levelName}" must be lower case letters, digits and _, starting with a letter`);
    }

    const contentDir = await modTools.getContentDir();

    for (const line of levelAdder.addLevel(contentDir, modDir, modName, levelName)) {
        console.log(line);
    }

    // The level uses the game's skydome and environment, so the mod needs its list of the game's files to build
    const { listFile, count, changed } = await sources.resolve(modDir, await builder.getBundleDirs(modName));

    if (changed) {
        console.log(`Listed ${count} files from the game's sources in "${listFile}"`);
    }

    console.log(
        `\nCompile the project in ToolCenter, then open levels/${modName}/${levelName}/world in the level editor.\n` +
        `To play it from ToolCenter, run with -auto-host-level ${levelName} -disable-tutorial-at-start.\n` +
        `Once it has geometry, compute occlusion culling in the level editor, then run vmb sync ${modName} to list its tome.\n` +
        `In the game, the level is on the map through the Custom Missions mod, which has to load before this one.`
    );
}

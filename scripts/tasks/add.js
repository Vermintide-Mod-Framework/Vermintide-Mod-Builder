const print = require('../print');

const pfs = require('../lib/pfs');

const cl = require('../modules/cl');

const modTools = require('../tools/mod_tools');
const builder = require('../tools/builder');
const levelAdder = require('../tools/level_adder');
const sources = require('../tools/sources');

// What vmb add can add to a mod, by kind
const KINDS = {
    level: addLevel
};

const USAGE = 'Usage: vmb add <kind> <mod_name> <name>, with <kind> one of: ' + Object.keys(KINDS).join(', ');

// Adds something to a mod: vmb add <kind> <mod_name> <name>
module.exports = async function taskAdd() {

    let [kind, modName, name] = cl.getPlainArgs();
    let modDir = modTools.getModDir(modName || '');

    let error = '';
    if (!kind || !modName || !name) {
        error = USAGE;
    }
    else if (!KINDS[kind]) {
        error = `Unknown kind "${kind}". ${USAGE}`;
    }
    else if (!modTools.validModName(modName)) {
        error = `Folder name "${modDir}" is invalid`;
    }
    else if (!await pfs.accessibleDir(modDir)) {
        error = `Folder "${modDir}" doesn't exist`;
    }

    if (error) {
        print.error(error);
        return { exitCode: 1, finished: true };
    }

    try {
        await KINDS[kind](modDir, modName, name);
    }
    catch (error) {
        print.error(error);
        return { exitCode: 1, finished: true };
    }

    return { exitCode: 0, finished: true };
};

// Adds a level to the mod and sets the Modding Tools Content's level editor up to work on it
async function addLevel(modDir, modName, levelName) {

    if (!/^[a-z][a-z0-9_]*$/.test(levelName)) {
        throw new Error(`Level name "${levelName}" must be lower case letters, digits and _, starting with a letter`);
    }

    let contentDir = await modTools.getContentDir();

    for (let line of levelAdder.addLevel(contentDir, modDir, modName, levelName)) {
        console.log(line);
    }

    // The level uses the game's skydome and environment, so the mod needs its list of the game's files to build
    let bundleDir;
    try {
        bundleDir = await modTools.getBundleDir(modName);
    }
    catch (error) {
        bundleDir = modTools.getDefaultBundleDir(modName);
    }

    let { bundleDirs } = await builder.getRelevantCfgParams(modName, bundleDir);
    let { listFile, count, changed } = await sources.resolve(modDir, bundleDirs);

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

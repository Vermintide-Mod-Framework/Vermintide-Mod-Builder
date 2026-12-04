const print = require('../print');

const pfs = require('../lib/pfs');

const cl = require('../modules/cl');

const modTools = require('../tools/mod_tools');
const levelAdder = require('../tools/level_adder');

// What vmb remove can remove from a mod, by kind
const KINDS = {
    level: removeLevel
};

const USAGE = 'Usage: vmb remove <kind> <mod_name> <name>, with <kind> one of: ' + Object.keys(KINDS).join(', ');

// Removes something vmb add added to a mod: vmb remove <kind> <mod_name> <name>
module.exports = async function taskRemove() {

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

// Removes a level from the mod and the Modding Tools Content. Its folder stays.
async function removeLevel(modDir, modName, levelName) {
    let contentDir = await modTools.getContentDir();

    for (let line of levelAdder.removeLevel(contentDir, modDir, modName, levelName)) {
        console.log(line);
    }
}

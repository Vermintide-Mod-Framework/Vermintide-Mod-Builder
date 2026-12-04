const print = require('../print');

const pfs = require('../lib/pfs');

const cl = require('../modules/cl');

const modTools = require('../tools/mod_tools');
const levelAdder = require('../tools/level_adder');

// Writes a mod's levels.lua again, and sets the Modding Tools Content up again for the levels in its config.json:
// vmb sync <mod_name>
module.exports = async function taskSync() {

    let [modName] = cl.getPlainArgs();
    let modDir = modTools.getModDir(modName || '');

    let error = '';
    if (!modName) {
        error = 'Usage: vmb sync <mod_name>';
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
        let contentDir = await modTools.getContentDir();
        let { levelNames, done, warnings } = levelAdder.syncLevels(contentDir, modDir, modName);

        if (levelNames.length === 0) {
            console.log(`${modName} has no levels in its config.json. vmb add level adds them there.`);
        }
        else {
            for (let line of done) {
                console.log(line);
            }

            console.log(`${modName}: ${levelNames.join(', ')} ` +
                (done.length > 0 ? 'set up in the Content' : 'already set up in the Content'));

            for (let warning of warnings) {
                print.warn(warning);
            }
        }
    }
    catch (error) {
        print.error(error);
        return { exitCode: 1, finished: true };
    }

    return { exitCode: 0, finished: true };
};

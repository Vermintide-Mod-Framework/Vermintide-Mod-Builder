const print = require('../print');

const pfs = require('../lib/pfs');

const cl = require('../modules/cl');

const modTools = require('../tools/mod_tools');
const levelAdder = require('../tools/level_adder');

// Makes the Modding Tools Content's compiler pick up changes in a mod's linked folders: vmb refresh <mod_name>
module.exports = async function taskRefresh() {

    let [modName] = cl.getPlainArgs();
    let modDir = modTools.getModDir(modName || '');

    let error = '';
    if (!modName) {
        error = 'Usage: vmb refresh <mod_name>';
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
        let done = levelAdder.refreshLinks(await modTools.getContentDir(), modDir, modName);

        if (done.length === 0) {
            console.log(`${modName} has no levels/${modName} or wwise/${modName} folder to link.`);
        }
        else {
            for (let line of done) {
                console.log(line);
            }

            console.log('Compile in ToolCenter to pick up the changes.');
        }
    }
    catch (error) {
        print.error(error);
        return { exitCode: 1, finished: true };
    }

    return { exitCode: 0, finished: true };
};

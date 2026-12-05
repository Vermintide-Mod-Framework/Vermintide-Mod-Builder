import * as print from '../print.js';

import * as cl from '../modules/cl.js';

import * as modTools from '../tools/mod_tools.js';
import * as levelAdder from '../tools/level_adder.js';

// Makes the Modding Tools Content's compiler pick up changes in a mod's linked folders: vmb refresh <mod_name>
export default async function taskRefresh() {

    const [modName] = cl.getPlainArgs();

    const error = modName ? await modTools.modFolderError(modName) : 'Usage: vmb refresh <mod_name>';

    if (error) {
        print.error(error);
        return { exitCode: 1, finished: true };
    }

    try {
        const done = levelAdder.refreshLinks(await modTools.getContentDir(), modTools.getModDir(modName), modName);

        if (done.length === 0) {
            console.log(`${modName} has no levels/${modName} or wwise/${modName} folder to link.`);
            return { exitCode: 0, finished: true };
        }

        done.forEach(line => console.log(line));
        console.log('Compile in ToolCenter to pick up the changes.');
    }
    catch (refreshError) {
        print.error(refreshError);
        return { exitCode: 1, finished: true };
    }

    return { exitCode: 0, finished: true };
}

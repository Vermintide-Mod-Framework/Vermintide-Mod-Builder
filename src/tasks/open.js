import openUrl from '../lib/open_url.js';

import * as print from '../print.js';

import * as pfs from '../lib/pfs.js';

import * as cl from '../modules/cl.js';

import * as modTools from '../tools/mod_tools.js';
import * as uploader from '../tools/uploader.js';

export default async function taskOpen() {

    const modName = modTools.getFirstModName();
    const modDir = modTools.getModDir(modName);
    let modId = cl.get('id') || null;

    // Validate modName if id wasn't provided
    if (!modId) {
        let error = '';
        if (!modTools.validModName(modName)) {
            error = `Folder name "${modDir}" is invalid`;
        }
        else if (!await pfs.accessibleDir(modDir)) {
            error = `Folder "${modDir}" doesn't exist`;
        }

        if (error) {
            print.error(error);
            return { exitCode: 1, finished: true };
        }
    }

    try {

        // Get mod id if it wasn't provided
        modId ??= await modTools.getModId(modName);

        // Form and open mod url
        console.log(`Opening ${uploader.formUrl(modId)}`);
        await openUrl(uploader.formSteamUrl(modId));
    }
    catch (error) {
        print.error(error);
        return { exitCode: 1, finished: true };
    }

    return { exitCode: 0, finished: true };
}

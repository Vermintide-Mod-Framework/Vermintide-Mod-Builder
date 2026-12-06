import openUrl from '../lib/open_url.js';

import * as print from '../print.js';

import * as cl from '../modules/cl.js';

import * as modTools from '../tools/mod_tools.js';
import * as uploader from '../tools/uploader.js';

export default async function taskOpen() {
    const modName = modTools.getFirstModName();
    let modId = cl.get('id') || null;

    // Validate modName if id wasn't provided
    if (!modId) {
        const error = await modTools.modFolderError(modName);

        if (error) {
            print.error(error);
            return 1;
        }
    }

    try {
        // Get mod id if it wasn't provided
        modId ??= await modTools.getModId(modName);

        // Form and open mod url
        print.log(`Opening ${uploader.formUrl(modId)}`);
        await openUrl(uploader.formSteamUrl(modId));
    } catch (error) {
        print.error(error);
        return 1;
    }

    return 0;
}

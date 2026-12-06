import openUrl from '../lib/open_url.js';

import * as print from '../print.js';

import * as cl from '../modules/cl.js';

import * as modTools from '../tools/mod_tools.js';
import * as uploader from '../tools/uploader.js';

export default async function taskUpload() {
    let exitCode = 0;

    if (cl.getPlainArgs().length === 0 && !cl.get('all')) {
        print.error('To upload all mods, use --all flag.');
        return 1;
    }

    const modNames = await modTools.getModNames();

    // Only print what we're gonna upload if there's more than one mod
    if (modNames.length > 1) {
        print.log(`Mods to upload:`);

        for (const modName of modNames) {
            print.log(`  ${modName}`);
        }
    } else if (modNames.length === 0) {
        print.log('No mods to upload');
    }

    const changenoteArg = cl.get('changenote');
    const changenote = typeof changenoteArg === 'string' ? changenoteArg : '';

    const shouldOpen = cl.get('open');
    const skip = cl.get('skip');

    // Get path to the Modding Tools
    let modToolsDir;
    try {
        modToolsDir = await modTools.getModToolsDir();
    } catch (error) {
        print.error(error);
        return 1;
    }

    for (const { modName, error } of await modTools.validateModNames(modNames, true)) {
        if (error) {
            print.error(`\n${error}`);
            exitCode = 1;
            continue;
        }

        try {
            print.log(`\nUploading ${modName}`);

            // Upload mod
            await uploader.uploadMod(modToolsDir, modName, changenote, skip);

            // Show mod url
            const modId = await modTools.getModId(modName);
            print.log(`Uploaded to ${uploader.formUrl(modId)}`);

            // Open mod url
            if (shouldOpen) {
                print.log(`Opening url...`);
                await openUrl(uploader.formSteamUrl(modId));
            }
        } catch (uploadError) {
            print.error(uploadError);
            exitCode = 1;
        }
    }

    return exitCode;
}

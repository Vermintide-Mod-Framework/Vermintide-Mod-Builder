import openUrl from '../lib/open_url.js';

import * as print from '../print.js';

import * as cl from '../modules/cl.js';

import * as modTools from '../tools/mod_tools.js';
import * as uploader from '../tools/uploader.js';

export default async function taskUpload() {

    let exitCode = 0;

    if (cl.getPlainArgs().length === 0 && !cl.get('all')) {
        print.error('To upload all mods, use --all flag.');
        return { exitCode: 1, finished: true };
    }

    const modNames = await modTools.getModNames();

    // Only print what we're gonna upload if there's more than one mod
    if (modNames.length > 1) {
        console.log(`Mods to upload:`);

        for (const modName of modNames) {
            console.log(`  ${modName}`);
        }
    }
    else if (modNames.length === 0) {
        console.log('No mods to upload');
    }

    const changenoteArg = cl.get('n', 'note', 'changenote');
    const changenote = typeof changenoteArg === 'string' ? changenoteArg : '';

    const shouldOpen = cl.get('o', 'open');
    const skip = cl.get('s', 'skip');

    // Get path to sdk
    let modToolsDir;
    try {
        modToolsDir = await modTools.getModToolsDir();
    }
    catch (error) {
        print.error(error);
        return { exitCode: 1, finished: true };
    }

    for (const { modName, error } of await modTools.validateModNames(modNames, true)) {

        if (error) {
            print.error(`\n${error}`);
            exitCode = 1;
            continue;
        }

        try {
            console.log(`\nUploading ${modName}`);

            // Upload mod
            await uploader.uploadMod(modToolsDir, modName, changenote, skip);

            // Show mod url
            const modId = await modTools.getModId(modName);
            console.log(`Uploaded to ${uploader.formUrl(modId)}`);

            // Open mod url
            if (shouldOpen) {
                console.log(`Opening url...`);
                await openUrl(uploader.formSteamUrl(modId));
            }
        }
        catch (uploadError) {
            print.error(uploadError);
            exitCode = 1;
        }
    }

    return { exitCode, finished: true };
}

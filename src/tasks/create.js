import openUrl from '../lib/open_url.js';

import * as print from '../print.js';

import * as pfs from '../lib/pfs.js';

import * as cfg from '../modules/cfg.js';
import * as config from '../modules/config.js';

import * as modTools from '../tools/mod_tools.js';
import * as modConfig from '../tools/mod_config.js';
import * as uploader from '../tools/uploader.js';
import * as templater from '../tools/templater.js';

export default async function taskCreate() {
    const params = modTools.getWorkshopParams();
    const modName = params.name;
    const modDir = modTools.getModDir(modName);

    // Validate modName
    let error = '';
    if (!modTools.validModName(modName)) {
        error = `Folder name "${modDir}" is invalid`;
    } else if (await pfs.accessibleDir(modDir)) {
        error = `Folder "${modDir}" already exists`;
    } else {
        try {
            uploader.checkVisibility(params.visibility, '-v');
        } catch (visibilityError) {
            error = visibilityError.message;
        }
    }

    if (error) {
        print.error(new Error(error));
        return 1;
    }

    try {
        // Copy and customize template
        print.log(`Copying template from "${config.get('templateDir')}"`);
        await templater.copyTemplate(params);

        // Copy placeholder .mod file
        await templater.createPlaceholderModFile(modName, params.content);

        // Create config.json unless the template has one
        if (modConfig.create(modName)) {
            print.log(`Made "${modConfig.filePath(modName)}"`);
        }

        // Create .cfg file
        params.filePath = cfg.getPath(modName);
        await cfg.writeFile(params);

        // Get path to sdk and upload mod. The uploader writes the new item's published_id to the .cfg.
        await uploader.uploadMod(await modTools.getModToolsDir(), modName);
        const modId = await modTools.getModId(modName);

        // Print and open url
        print.log(
            `Now you need to subscribe to ${uploader.formUrl(modId)} in order to be able to build and test your mod.`
        );
        print.log(`Opening url...`);
        await openUrl(uploader.formSteamUrl(modId));
    } catch (createError) {
        print.error(createError);

        // The Workshop item exists, so deleting the folder would lose its id
        if (await modTools.hasModId(modName)) {
            print.error(`The upload worked, so "${modDir}" is kept.`);
            return 1;
        }

        // Cleanup directory if it has been created
        if (await pfs.accessibleDir(modDir)) {
            try {
                await pfs.deleteDirectory(modDir);
            } catch (deleteError) {
                print.error(deleteError);
            }
        }

        return 1;
    }

    return 0;
}

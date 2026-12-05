const openUrl = require('../lib/open_url');

const print = require('../print');

const pfs = require('../lib/pfs');

const cfg = require('../modules/cfg');
const config = require('../modules/config');

const modTools = require('../tools/mod_tools');
const modConfig = require('../tools/mod_config');
const uploader = require('../tools/uploader');
const templater = require('../tools/templater');

module.exports = async function taskCreate() {

    let exitCode = 0;

    let params = modTools.getWorkshopParams();
    let modName = params.name;
    let modDir = modTools.getModDir(modName);

    // Validate modName
    let error = '';
    if (!modTools.validModName(modName)) {
        error = `Folder name "${modDir}" is invalid`;
    }
    else if (await pfs.accessibleDir(modDir)) {
        error = `Folder "${modDir}" already exists`;
    }
    else {
        try {
            uploader.checkVisibility(params.visibility, '-v');
        }
        catch (visibilityError) {
            error = visibilityError.message;
        }
    }

    if (error) {
        print.error(new Error(error));
        return { exitCode: 1, finished: true };
    }

    try {

        // Copy and customize template
        console.log(`Copying template from "${config.get('templateDir')}"`);
        await templater.copyTemplate(params);

        // Copy placeholder .mod file
        await templater.createPlaceholderModFile(modName, params.content);

        // The mod's config.json, with its sections empty, unless the template has one
        if (modConfig.create(modDir)) {
            console.log(`Made "${modConfig.filePath(modDir)}"`);
        }

        // Create .cfg file
        params.filePath = cfg.getPath(modName);
        await cfg.writeFile(params);

        // Get path to sdk and upload mod
        let modId = await uploader.uploadMod(await modTools.getModToolsDir(), modName);

        // Print and optionally open url if -o flag was set
        let modUrl = uploader.formUrl(modId);
        let modSteamUrl = uploader.formSteamUrl(modId);
        console.log(`Now you need to subscribe to ${modUrl} in order to be able to build and test your mod.`);
        console.log(`Opening url...`);
        await openUrl(modSteamUrl);
    }
    catch (error) {
        print.error(error);
        exitCode = 1;

        // Cleanup directory if it has been created
        let modDir = modTools.getModDir(modName);
        if (await pfs.accessibleDir(modDir)) {

            try {
                await pfs.deleteDirectory(modDir);
            }
            catch (error) {
                print.error(error);
            }
        }
    }

    return { exitCode, finished: true };
};

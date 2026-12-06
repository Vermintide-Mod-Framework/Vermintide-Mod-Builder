import openUrl from '../lib/open_url.js';

import * as print from '../print.js';

import * as pfs from '../lib/pfs.js';
import * as path from '../lib/path.js';

import * as cfg from '../modules/cfg.js';
import * as config from '../modules/config.js';

import * as modTools from '../tools/mod_tools.js';
import * as builder from '../tools/builder.js';
import * as uploader from '../tools/uploader.js';
import * as templater from '../tools/templater.js';

export default async function taskPublish() {
    // Publish and build params
    let params;
    const buildParams = await modTools.getBuildParams();

    // Make sure that params are valid and mod hasn't been published already
    try {
        // Validate template - we'll be copying image preview from it.
        // Before _getPublishParams, which may write a new .cfg that would be left behind.
        await templater.validateTemplate(config.get('templateDir'));

        params = await _getPublishParams();
    } catch (error) {
        print.error(error);
        return 1;
    }

    const modName = params.name;
    const modDir = modTools.getModDir(modName);

    try {
        // Get path to sdk
        const toolsDir = await modTools.getModToolsDir();

        // Build mod
        await builder.buildMod(toolsDir, modName, {
            shouldRemoveTemp: buildParams.shouldRemoveTemp,
            makeWorkshopCopy: false,
            verbose: buildParams.verbose,
            ignoreBuildErrors: buildParams.ignoreBuildErrors,
            modId: null,
            copySource: buildParams.copySource,
            useModCore: buildParams.useModCore
        });

        print.log();

        // Copy item preview file if it doesn't exist so that uploading works
        await pfs.copyIfDoesntExist(
            path.combine(config.get('templateDir'), config.get('itemPreview')),
            path.combine(modDir, params.itemPreview)
        );

        // Upload mod
        await uploader.uploadMod(toolsDir, modName);

        // Print and open mod url
        const modId = await modTools.getModId(modName);
        print.log(`Uploaded to ${uploader.formUrl(modId)}`);
        print.log(`Opening url...`);
        await openUrl(uploader.formSteamUrl(modId));
    } catch (error) {
        print.error(error);

        // Clean up .cfg file if it was created. After the upload made the Workshop item, the .cfg has its id.
        if (params.cfgCreated && (await modTools.hasModId(modName))) {
            print.error(`The upload worked, so "${cfg.getPath(modName)}" is kept.`);
        } else if (params.cfgCreated) {
            try {
                await pfs.unlink(cfg.getPath(modName));
            } catch {
                // Report the original error instead
            }
        }

        return 1;
    }

    return 0;
}

// Gets and validates publishing params based on workshop uploading params
async function _getPublishParams() {
    // The uploader needs an item preview, so start with the default one
    const params = { ...modTools.getWorkshopParams(), itemPreview: config.get('itemPreview') };

    const modName = params.name;
    const modDir = modTools.getModDir(modName);

    // Validate mod name
    if (!modTools.validModName(modName)) {
        throw new Error(`Folder name "${modDir}" is invalid`);
    }

    // Make sure mod folder exists
    if (!(await pfs.accessibleDir(modDir))) {
        throw new Error(`Folder "${modDir}" doesn't exist`);
    }

    uploader.checkVisibility(params.visibility, '-v');

    // Read .cfg file if it exists, or create it based on params
    const cfgPath = cfg.getPath(modName);
    let cfgData = '';
    params.cfgCreated = false;
    try {
        cfgData = await cfg.readFile(cfgPath);
    } catch {
        params.filePath = cfgPath;
        await cfg.writeFile(params);
        params.cfgCreated = true;
    }

    if (cfgData) {
        // Take image preview file name from .cfg
        try {
            params.itemPreview = cfg.getMappedValue(cfgPath, cfgData, 'itemPreview');
        } catch {
            // Keep the default
        }

        // Check if mod has been published already
        if (cfg.getValue(cfgData, 'published_id', 'number')) {
            throw new Error(
                `Mod has already been published with item cfg "${cfgPath}".\n` +
                    `Use 'vmb upload' or specify a different item cfg file with --cfg instead.`
            );
        }

        print.log(`Using existing ${cfg.getBase()}. Command line arguments will be ignored.`);
    }

    return params;
}

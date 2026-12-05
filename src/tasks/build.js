import * as print from '../print.js';

import * as modTools from '../tools/mod_tools.js';
import * as builder from '../tools/builder.js';

export default async function taskBuild() {

    let exitCode = 0;

    const { modNames, verbose, shouldRemoveTemp, modId, makeWorkshopCopy, ignoreBuildErrors, copySource, useModCore } = await modTools.getBuildParams();

    // Only print what we're gonna build if there's more than one mod
    if (modNames.length > 1) {
        console.log(`Mods to build:`);
        for (const modName of modNames) {
            console.log(`  ${modName}`);
        }
    }
    else if (modNames.length === 0) {
        console.log(`No mods to build`);
        return { exitCode, finished: true };
    }

    // Find where mod sdk is
    let toolsDir;
    try {
        toolsDir = await modTools.getModToolsDir();
    }
    catch (error) {
        print.error(error);
        return { exitCode: 1, finished: true };
    }

    // Batch build mods
    for (const { modName, error } of await modTools.validateModNames(modNames, false)) {

        if (error) {
            print.error(`\n${error}`);
            exitCode = 1;
            continue;
        }

        try {
            await builder.buildMod(toolsDir, modName, {
                shouldRemoveTemp,
                makeWorkshopCopy,
                verbose,
                ignoreBuildErrors,
                modId,
                copySource,
                useModCore
            });
        }
        catch (buildError) {
            print.error(buildError);
            exitCode = 1;
        }
    }

    return { exitCode, finished: true };
}

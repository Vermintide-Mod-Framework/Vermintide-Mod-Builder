import * as pfs from '../lib/pfs.js';
import * as path from '../lib/path.js';
import * as str from '../lib/str.js';

import * as print from '../print.js';

import * as cl from '../modules/cl.js';
import * as config from '../modules/config.js';
import * as cfg from '../modules/cfg.js';

import * as modTools from '../tools/mod_tools.js';
import * as modConfig from '../tools/mod_config.js';
import * as uploader from '../tools/uploader.js';

export default async function taskInfo() {
    let exitCode = 0;

    const modNames = await modTools.getModNames();
    const showCfg = cl.get('show-cfg') || false;

    if (modNames.length > 1) {
        console.log(`Showing information for mods:`);
        for (const modName of modNames) {
            console.log(`  ${modName}`);
        }
    } else if (modNames.length === 0) {
        console.log(`No mods found`);
        return { exitCode, finished: true };
    }

    for (const { modName, modDir, cfgExists, error } of await modTools.validateModNames(modNames, false)) {
        if (error) {
            print.error(`\n${error}`);
            exitCode = 1;
            continue;
        }

        const cfgDir = cfg.getDir(modName);
        const cfgBase = cfg.getBase();

        console.log(`\n${modName} information:`);

        console.log(`Folder: "${modDir}"`);

        try {
            const modId = await modTools.getModId(modName);
            console.log(`Published: ${uploader.formUrl(modId)}`);
        } catch {
            const explanation = cfgExists
                ? `"published_id" not found in "${cfgDir}/${cfgBase}"`
                : `"${cfgDir}/${cfgBase}" not found`;

            print.warn(`Not published (${explanation})`);
        }

        let bundleDir = null;
        let reason = `bundle not found`;

        if (cfgExists) {
            try {
                bundleDir = await modTools.getBundleDir(modName);
            } catch {
                reason = `bundle folder not found`;
            }
        }

        bundleDir ||= modTools.getDefaultBundleDir(modName);

        let bundleName = null;

        try {
            const bundleNames = await pfs.getFileNames(bundleDir);
            bundleName =
                bundleNames.find(fileName => path.parse(fileName).ext === config.get('bundleExtension')) ?? null;

            if (!bundleName) {
                reason = `bundle not found in "${bundleDir}"`;
            }
        } catch {
            reason = `bundle folder "${bundleDir}" not found`;
        }

        try {
            const stats = await pfs.stat(path.combine(bundleDir, bundleName));
            console.log(`Last built: ${stats.mtime} ("${bundleDir}/${bundleName}")`);
        } catch {
            print.warn(`Not built (${reason})`);
        }

        if (showCfg && cfgExists) {
            console.log(`${cfgBase} in "${cfgDir}":`);
            const cfgData = await cfg.readFile(cfg.getPath(modName));
            console.log(str.rmn(cfgData).replace(/^/gm, '  '));
        } else if (cfgExists) {
            console.log(`Found ${cfgBase} in "${cfgDir}"`);
        } else {
            print.warn(`No ${cfgBase} in "${cfgDir}"`);
        }

        try {
            console.log(levelsLine(modDir));
        } catch (configError) {
            print.warn(`Couldn't read "${modConfig.filePath(modDir)}": ${configError.message}`);
        }
    }

    return { exitCode, finished: true };
}

export function levelsLine(modDir) {
    const levelNames = Object.keys(modConfig.read(modDir).levels);
    return levelNames.length > 0 ? `Levels: ${levelNames.join(', ')}` : 'No levels';
}

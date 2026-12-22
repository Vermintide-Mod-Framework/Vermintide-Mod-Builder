import * as pfs from '../lib/pfs.js';
import * as path from '../lib/path.js';
import * as str from '../lib/str.js';

import * as print from '../print.js';

import * as cl from '../modules/cl.js';
import * as config from '../modules/config.js';
import * as cfg from '../modules/cfg.js';

import * as modTools from '../tools/mod_tools.js';
import * as modConfig from '../tools/mod_config.js';
import * as levelAdder from '../tools/level_adder.js';
import * as levelsPackage from '../tools/levels_package.js';
import * as sources from '../tools/sources.js';
import * as uploader from '../tools/uploader.js';

export default async function taskInfo() {
    let exitCode = 0;
    let triedContent = false;

    const modNames = await modTools.getModNames();
    const showCfg = cl.get('show-cfg') || false;

    if (modNames.length > 1) {
        print.log(`Showing information for mods:`);
        for (const modName of modNames) {
            print.log(`  ${modName}`);
        }
    } else if (modNames.length === 0) {
        print.log(`No mods found`);
        return exitCode;
    }

    let mods;
    try {
        mods = await modTools.validateModNames(modNames, false);
    } catch (error) {
        print.error(error);
        return 1;
    }

    for (const { modName, modDir, cfgExists } of mods) {
        const cfgDir = cfg.getDir(modName);
        const cfgBase = cfg.getBase();

        print.log(`\n${modName} information:`);

        print.log(`Folder: "${modDir}"`);

        let cfgData = null;
        if (cfgExists) {
            try {
                cfgData = await cfg.readFile(cfg.getPath(modName));
            } catch (cfgError) {
                print.error(cfgError);
                exitCode = 1;
                continue;
            }
        }

        try {
            const modId = await modTools.getModId(modName);
            print.log(`Published: ${uploader.formUrl(modId)}`);
        } catch {
            const explanation = cfgExists
                ? `"published_id" not found in "${cfgDir}/${cfgBase}"`
                : `"${cfgDir}/${cfgBase}" not found`;

            print.warn(`Not published (${explanation})`);
        }

        if (cfgExists) {
            print.log(`Visibility: ${cfg.getValue(cfgData, 'visibility', 'string') ?? 'not set'}`);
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
            print.log(`Last built: ${stats.mtime} ("${bundleDir}/${bundleName}")`);
        } catch {
            print.warn(`Not built (${reason})`);
        }

        if (cfgExists) {
            if (showCfg) {
                print.log(`${cfgBase} in "${cfgDir}":`);
                const cfgText = await pfs.readFile(cfg.getPath(modName), 'utf8');
                print.log(str.rmn(cfgText).replace(/^/gm, '  '));
            } else {
                print.log(`Found ${cfgBase} in "${cfgDir}"`);
            }
        } else {
            print.warn(`No ${cfgBase} in "${cfgDir}"`);
        }

        const listedCount = sources.listedCount(modName);
        print.log(listedCount === null ? 'No sources.txt' : `Game files: ${listedCount} in sources.txt`);

        let levelNames;
        try {
            levelNames = Object.keys(modConfig.read(modName).levels);
        } catch (configError) {
            print.warn(`Couldn't read "${modConfig.filePath(modName)}": ${configError.message}`);
            continue;
        }

        if (levelNames.length > 0 && !triedContent) {
            triedContent = true;

            try {
                await modTools.getContentDir();
            } catch (contentError) {
                print.warn(`${contentError.message}\nCan't check the levels in the Modding Tools Content.`);
            }
        }

        levelLines(modName, levelNames).forEach(line => print.log(line));
        (await packageLines(modName)).forEach(line => print.log(line));
    }

    return exitCode;
}

// For a mod with dependencies.externalize on. The game packages that have the most of what levels.package lists.
async function packageLines(modName) {
    let suggestions;

    try {
        suggestions = await levelsPackage.suggestPackages(modName);
    } catch (error) {
        return [`Can't check the game's packages: ${error.message}`];
    }

    if (!suggestions || suggestions.packages.length === 0) {
        return [];
    }

    return [
        `levels.package lists ${suggestions.listed} resources. These game packages have the most of them.`,
        ...suggestions.packages.map(
            ({ names, count, size, hasTome }) =>
                `  ${names.join(' + ')} (removes ${count} resources from bundle, adds ${Math.round(size / 1e6)} MB on load)` +
                (hasTome ? ' - includes Umbra tome' : '')
        ),
        'To reduce the bundle size of the mod, add the top one to the "packages" in the dependencies section of config.json and run vmb generate. ' +
            'Note that including too many packages can significantly increase loading times.'
    ];
}

// Without the Content in config, the levels are listed without the Content check
export function levelLines(modName, levelNames) {
    if (levelNames.length === 0) {
        return ['No levels'];
    }

    return [
        'Levels:',
        ...levelNames.map(levelName => {
            if (!config.has('contentDir')) {
                return `  ${levelName}`;
            }

            const missing = levelAdder.missingSetup(modName, levelName);
            const commands = [
                ...(missing.some(item => item.startsWith('link to ')) ? [`vmb link ${modName}`] : []),
                ...(missing.some(item => !item.startsWith('link to ')) ? [`vmb generate ${modName}`] : [])
            ];

            return missing.length === 0
                ? `  ${levelName}`
                : `  ${levelName} - missing from the Modding Tools Content (${missing.join(', ')}). Run ${commands.join(' and ')}.`;
        })
    ];
}

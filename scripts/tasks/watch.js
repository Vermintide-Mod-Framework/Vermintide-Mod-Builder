
const print = require('../print');

const watch = require('../lib/glob-debounced-watch');
const path = require('../lib/path');
const cl = require('../modules/cl');

const config = require('../modules/config');

const modTools = require('../tools/mod_tools');
const builder = require('../tools/builder');
const levelAdder = require('../tools/level_adder');
const sources = require('../tools/sources');

// What vmb watch can do when a mod changes, in the order they run. watch_actions in the config says which, and
// --no-<action> turns one off for a run. sync comes first, as it writes the mod's levels.lua and package, which resolve
// and build read.
const ACTIONS = ['sync', 'resolve', 'build', 'refresh'];

// The level editor's working files in a level's folder: its backups, the culling scene and the navigation generator's
// files. The game's own levels don't have them, and changes to them don't start the actions.
const EDITOR_FILES = ['*.level.backup', '*.umbrascene', 'Generator.DataIndex', 'Generator.GenIO', '*.ClientInput', '*.processed'];

// How long, in milliseconds, a file has to stay unchanged before its change counts
const WRITE_FINISH_TIME = 2000;

module.exports = async function taskWatch() {

    let exitCode = 0;

    let { modNames, verbose, shouldRemoveTemp, modId, makeWorkshopCopy, ignoreBuildErrors, copySource, useModCore } = await modTools.getBuildParams();

    if (modNames.length === 0) {
        console.log(`No mods to watch`);
        return { exitCode, finished: true };
    }

    let actions;
    try {
        actions = _getActions();
    }
    catch (error) {
        print.error(error);
        return { exitCode: 1, finished: true };
    }

    // Get path to sdk
    let toolsDir;
    try {
        toolsDir = await modTools.getModToolsDir();
    }
    catch (error) {
        print.error(error);
        return { exitCode: 1, finished: true };
    };

    // The Modding Tools Content, which sync and refresh change
    let contentDir = null;
    if (actions.includes('sync') || actions.includes('refresh')) {
        try {
            contentDir = await modTools.getContentDir();
        }
        catch (error) {
            print.error(error);
            return { exitCode: 1, finished: true };
        }
    }

    console.log();
    console.log(`On changes: ${actions.join(', ')}`);

    let isRunning = false;
    let queue = [];
    let mods = {};

    for (let { modName, modDir, error } of await modTools.validateModNames(modNames, makeWorkshopCopy && !modId)) {

        if (error) {
            print.error(error);
            exitCode = 1;
            continue;
        }

        console.log(`Watching ${modName}...`);

        // Determine where built mod is gonna be put
        let bundleDir;
        try {
            bundleDir = await modTools.getBundleDir(modName);
        }
        catch (error) {
            bundleDir = modTools.getDefaultBundleDir(modName);
        }

        let { bundleDirs } = await builder.getRelevantCfgParams(modName, bundleDir);
        mods[modName] = { modDir, bundleDirs };

        // These files will be watched
        let src = [modDir];

        let ignoredSrc = [
            // Ignore temp files stingray creates
            modDir + '/*.tmp',
            ...EDITOR_FILES.map(pattern => modDir + '/**/' + pattern)
        ];

        // Ignore folders with built files
        for (let bundleDir of bundleDirs) {
            ignoredSrc.push(bundleDir + '/**');
        }

        for (let ignoredDir of config.get('ignoredDirsPerMod')) {
            ignoredDir = path.combine(modDir, ignoredDir);
            ignoredSrc.push(ignoredDir + '/**');
        }

        for (let pattern of ignoredSrc) {

            if(cl.get('verbose')) {
                console.log(`   Ignoring "${pattern}"`);
            }

            src.push('!' + pattern);
        }

        // A change counts once the file has stopped changing, so a big level isn't read while the editor writes it
        let options = {
            awaitWriteFinish: { stabilityThreshold: WRITE_FINISH_TIME, pollInterval: 100 }
        };

        // watch module doesn't ignore dot files by default
        if(!config.get('includeDotFiles')) {
            options.ignored = /(^|[\/\\])\../;
        }

        let watcher = watch(src, options, async (callback) => {

            // Several files changed at once run the actions once
            if (!queue.includes(modName)) {
                queue.push(modName);
            }

            if(!isRunning) {
                await runQueuedMods();
            }

            callback();
        });

        watcher.on('error', (error) => {
            print.error(error);
            exitCode = 1;
        });
    };

    async function runQueuedMods() {
        isRunning = true;

        while(queue.length > 0) {
            let modName = queue.shift();

            // Each action relies on the ones before it, so a failed one stops the rest
            for (let action of actions) {
                try {
                    await runAction(action, modName);
                }
                catch (error) {
                    print.error(error);
                    print.error(`Stopped ${modName}'s actions after ${action} failed`);
                    exitCode = 1;
                    break;
                }
            }
        }

        isRunning = false;
    }

    async function runAction(action, modName) {
        let { modDir, bundleDirs } = mods[modName];

        switch (action) {

            // Only mods that take files from the game's sources have a list; the others build from their own folder
            case 'resolve': {
                if (!sources.hasList(modDir)) {
                    break;
                }

                let { listFile, count, changed } = await sources.resolve(modDir, bundleDirs);

                if (changed) {
                    console.log(`${modName}: ${count} files from the game's sources, listed in "${listFile}"`);
                }
                break;
            }

            // Mods without levels in config.json have nothing to sync
            case 'sync': {
                let { done, warnings } = levelAdder.syncLevels(contentDir, modDir, modName);
                done.forEach(line => console.log(line));
                warnings.forEach(warning => print.warn(warning));
                break;
            }

            case 'build':
                await builder.buildMod(toolsDir, modName, {
                    shouldRemoveTemp,
                    makeWorkshopCopy,
                    verbose,
                    ignoreBuildErrors,
                    modId,
                    copySource,
                    useModCore
                });
                break;

            // Only the links the Content already has to the mod
            case 'refresh':
                levelAdder.refreshLinks(contentDir, modDir, modName, true).forEach(line => console.log(line));
                break;
        }
    }

    return { exitCode, finished: false };
};

// The actions in watch_actions in the config, without the ones turned off with --no-<action>, in the order they run
function _getActions() {
    return pickActions(config.get('watchActions'), action => cl.get('no-' + action));
}

// The actions in the list given, without the ones isTurnedOff says are, in the order they run
function pickActions(actions, isTurnedOff) {

    if (!Array.isArray(actions)) {
        throw new Error(`watch_actions must be a list of: ${ACTIONS.join(', ')}`);
    }

    for (let action of actions) {
        if (!ACTIONS.includes(action)) {
            throw new Error(`Unknown watch action "${action}". The actions are: ${ACTIONS.join(', ')}`);
        }
    }

    let picked = ACTIONS.filter(action => actions.includes(action) && !isTurnedOff(action));

    if (picked.length === 0) {
        throw new Error(`Every watch action is turned off. The actions are: ${ACTIONS.join(', ')}`);
    }

    return picked;
}

module.exports.pickActions = pickActions;

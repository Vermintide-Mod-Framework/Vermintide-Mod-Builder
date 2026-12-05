import watch from 'glob-watcher';

import * as print from '../print.js';

import * as path from '../lib/path.js';

import * as cl from '../modules/cl.js';
import * as config from '../modules/config.js';

import * as modTools from '../tools/mod_tools.js';
import * as builder from '../tools/builder.js';
import * as levelAdder from '../tools/level_adder.js';
import * as sources from '../tools/sources.js';

// What vmb watch can do when a mod changes, in the order they run. watch_actions in the config says which, and
// --no-<action> turns one off for a run. sync comes first, as it writes the mod's levels.lua and package, which resolve
// and build read.
const ACTIONS = ['sync', 'resolve', 'build', 'refresh'];

// The level editor's working files in a level's folder: its backups, the culling scene and the navigation generator's
// files. The game's own levels don't have them, and changes to them don't start the actions.
const EDITOR_FILES = ['*.level.backup', '*.umbrascene', 'Generator.DataIndex', 'Generator.GenIO', '*.ClientInput', '*.processed'];

// How long, in milliseconds, a file has to stay unchanged before its change counts
const WRITE_FINISH_TIME = 2000;

export default async function taskWatch() {

    let exitCode = 0;

    const { modNames, verbose, shouldRemoveTemp, modId, makeWorkshopCopy, ignoreBuildErrors, copySource, useModCore } = await modTools.getBuildParams();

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
    }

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
    const queue = [];
    const mods = {};

    const runAction = async (action, modName) => {
        const { modDir, bundleDirs } = mods[modName];

        switch (action) {

            // Only mods that take files from the game's sources have a list; the others build from their own folder
            case 'resolve': {
                if (!sources.hasList(modDir)) {
                    break;
                }

                const { listFile, count, changed } = await sources.resolve(modDir, bundleDirs);

                if (changed) {
                    console.log(`${modName}: ${count} files from the game's sources, listed in "${listFile}"`);
                }
                break;
            }

            // Mods without levels in config.json have nothing to sync
            case 'sync': {
                const { done, warnings } = levelAdder.syncLevels(contentDir, modDir, modName);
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
    };

    const runQueuedMods = async () => {
        isRunning = true;

        while (queue.length > 0) {
            const modName = queue.shift();

            // Each action relies on the ones before it, so a failed one stops the rest
            for (const action of actions) {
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
    };

    for (const { modName, modDir, error } of await modTools.validateModNames(modNames, makeWorkshopCopy && !modId)) {

        if (error) {
            print.error(error);
            exitCode = 1;
            continue;
        }

        console.log(`Watching ${modName}...`);

        // The folders with built files aren't the mod's sources, nor watched
        const bundleDirs = await builder.getBundleDirs(modName);
        mods[modName] = { modDir, bundleDirs };

        const ignoredSrc = [
            // Ignore temp files stingray creates
            `${modDir}/*.tmp`,
            ...EDITOR_FILES.map(pattern => `${modDir}/**/${pattern}`),
            ...bundleDirs.map(bundleDir => `${bundleDir}/**`),
            ...config.get('ignoredDirsPerMod').map(ignoredDir => `${path.combine(modDir, ignoredDir)}/**`)
        ];

        if (cl.get('verbose')) {
            ignoredSrc.forEach(pattern => console.log(`   Ignoring "${pattern}"`));
        }

        // These files will be watched
        const src = [modDir, ...ignoredSrc.map(pattern => '!' + pattern)];

        // A change counts once the file has stopped changing, so a big level isn't read while the editor writes it
        const options = {
            awaitWriteFinish: { stabilityThreshold: WRITE_FINISH_TIME, pollInterval: 100 }
        };

        // watch module doesn't ignore dot files by default
        if (!config.get('includeDotFiles')) {
            options.ignored = /(^|[\/\\])\../;
        }

        // glob-watcher waits for changes to stop for a moment before it calls this, and while it runs, queues one more
        // call for the changes made meanwhile
        const watcher = watch(src, options, async () => {

            // Several files changed at once run the actions once
            if (!queue.includes(modName)) {
                queue.push(modName);
            }

            if (!isRunning) {
                await runQueuedMods();
            }
        });

        watcher.on('error', watchError => {
            print.error(watchError);
            exitCode = 1;
        });
    }

    return { exitCode, finished: false };
}

// The actions in watch_actions in the config, without the ones turned off with --no-<action>, in the order they run
function _getActions() {
    return pickActions(config.get('watchActions'), action => cl.get('no-' + action));
}

// The actions in the list given, without the ones isTurnedOff says are, in the order they run
export function pickActions(actions, isTurnedOff) {

    if (!Array.isArray(actions)) {
        throw new Error(`watch_actions must be a list of: ${ACTIONS.join(', ')}`);
    }

    const unknown = actions.find(action => !ACTIONS.includes(action));
    if (unknown !== undefined) {
        throw new Error(`Unknown watch action "${unknown}". The actions are: ${ACTIONS.join(', ')}`);
    }

    const picked = ACTIONS.filter(action => actions.includes(action) && !isTurnedOff(action));

    if (picked.length === 0) {
        throw new Error(`Every watch action is turned off. The actions are: ${ACTIONS.join(', ')}`);
    }

    return picked;
}

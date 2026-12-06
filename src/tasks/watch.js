import fs from 'node:fs';

import watch from 'glob-watcher';

import * as print from '../print.js';

import * as path from '../lib/path.js';

import * as cl from '../modules/cl.js';
import * as config from '../modules/config.js';

import * as modTools from '../tools/mod_tools.js';
import * as builder from '../tools/builder.js';
import * as levelAdder from '../tools/level_adder.js';
import * as modConfig from '../tools/mod_config.js';
import * as sources from '../tools/sources.js';

// In run order. sync goes first since it writes levels.lua and the package, which resolve and build read.
const ACTIONS = ['sync', 'resolve', 'build'];

// Run once per mod when vmb watch starts. It's quick; resolve and build wait for the first change.
const START_ACTIONS = ['sync'];

// Files the level editor writes that shouldn't trigger a rebuild: backups, the culling scene, navmesh generator files
const EDITOR_FILES = [
    '*.level.backup',
    '*.umbrascene',
    'Generator.DataIndex',
    'Generator.GenIO',
    '*.ClientInput',
    '*.processed'
];

// ms a file has to stay unchanged before we react, so we don't read a big level while the editor is still writing it
const WRITE_FINISH_TIME = 2000;

export default async function taskWatch() {
    let exitCode = 0;

    const { modNames, verbose, shouldRemoveTemp, modId, makeWorkshopCopy, ignoreBuildErrors, copySource, useModCore } =
        await modTools.getBuildParams();

    if (modNames.length === 0) {
        print.log(`No mods to watch`);
        return exitCode;
    }

    let actions;
    try {
        actions = _getActions();
    } catch (error) {
        print.error(error);
        return 1;
    }

    // Only build needs the SDK
    let toolsDir = null;
    if (actions.includes('build')) {
        try {
            toolsDir = await modTools.getModToolsDir();
        } catch (error) {
            print.error(error);
            return 1;
        }
    }

    // Only sync needs the Content, and only for mods with levels. A broken config.json is reported further down.
    if (actions.includes('sync') && modNames.some(modName => _hasLevelsQuietly(modName))) {
        try {
            await modTools.getContentDir();
        } catch (error) {
            print.error(error);
            return 1;
        }
    }

    print.log();
    print.log(`On changes: ${actions.join(', ')}`);

    let isRunning = false;
    const queue = [];

    // What resolve and sync last wrote to sources.txt and levels.lua, by file. Watch sees its own writes as changes,
    // and those mustn't start another run. A change someone else makes to them, like a vmb resolve run by hand, still
    // does.
    const ownWrites = new Map();
    const rememberOwnWrites = modName => {
        for (const file of [sources.listFile(modName), levelAdder.levelsScriptFile(modName)]) {
            ownWrites.set(_key(file), _readQuietly(file));
        }
    };
    const isOwnWrite = file => ownWrites.has(file) && ownWrites.get(file) === _readQuietly(file);
    const runAction = async (action, modName) => {
        switch (action) {
            case 'resolve': {
                if (!sources.hasList(modName)) {
                    break;
                }

                const { listFile, count, changed } = await sources.resolve(modName);

                if (changed) {
                    print.log(`${modName}: ${count} files from the game's sources, listed in "${listFile}"`);
                }
                break;
            }

            case 'sync': {
                // A level added while watching needs the Content too
                if (levelAdder.hasLevels(modName)) {
                    await modTools.getContentDir();
                }

                levelAdder.syncLevels(modName).done.forEach(line => print.log(line));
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
        }
    };

    const runQueuedMods = async () => {
        isRunning = true;

        while (queue.length > 0) {
            const modName = queue.shift();

            // Each action depends on the previous ones, so stop on the first failure
            for (const action of actions) {
                try {
                    await runAction(action, modName);
                } catch (error) {
                    print.error(error);
                    print.error(`Stopped ${modName}'s actions after ${action} failed`);
                    exitCode = 1;
                    break;
                }
            }

            rememberOwnWrites(modName);
        }

        isRunning = false;
    };

    for (const { modName, modDir, error } of await modTools.validateModNames(modNames, makeWorkshopCopy && !modId)) {
        if (error) {
            print.error(error);
            exitCode = 1;
            continue;
        }

        const bundleDirs = await modTools.getBundleDirs(modName);

        let ignoredDirs;
        try {
            ignoredDirs = modConfig.ignoredDirs(modName);
        } catch (configError) {
            print.error(configError);
            exitCode = 1;
            continue;
        }

        const ignoredSrc = [
            ...EDITOR_FILES.map(pattern => `${modDir}/**/${pattern}`),
            ...bundleDirs.map(bundleDir => `${bundleDir}/**`),
            ...ignoredDirs.map(ignoredDir => `${ignoredDir}/**`)
        ];

        if (cl.get('verbose')) {
            ignoredSrc.forEach(pattern => print.log(`   Ignoring "${pattern}"`));
        }

        // Catch up on what changed while vmb watch wasn't running, like a Steam update or a level saved in the editor.
        // Before the watcher starts, so these don't count as changes.
        for (const action of actions.filter(action => START_ACTIONS.includes(action))) {
            try {
                await runAction(action, modName);
            } catch (startError) {
                print.error(startError);
                print.error(`Stopped ${modName}'s ${action} at start`);
                exitCode = 1;
                break;
            }
        }

        rememberOwnWrites(modName);

        // Ignored through the option, not as !patterns: chokidar runs paths through path.normalize, which on Node 26
        // turns "!E:/..." into ".\!E:\...", so it never sees the ! and ignores nothing.
        // The watch module doesn't ignore dot files by default. Only the path inside the mod counts, so a dot folder
        // above the mods folder doesn't hide everything.
        const isDotFile = file =>
            path
                .relative(modDir, file)
                .split(/[/\\]/)
                .some(name => name.startsWith('.'));
        const options = {
            ignored: config.get('includeDotFiles') ? ignoredSrc : [...ignoredSrc, isDotFile],
            awaitWriteFinish: { stabilityThreshold: WRITE_FINISH_TIME, pollInterval: 100 }
        };

        // The files that changed since the last call
        const changedFiles = new Set();

        // glob-watcher debounces changes and queues at most one more call while this one runs
        const watcher = watch(modDir, options, async () => {
            const changed = [...changedFiles];
            changedFiles.clear();

            if (changed.length > 0 && changed.every(isOwnWrite)) {
                return;
            }

            if (!queue.includes(modName)) {
                queue.push(modName);
            }

            if (!isRunning) {
                await runQueuedMods();
            }
        });

        watcher.on('all', (event, file) => changedFiles.add(_key(file)));

        // Changes made before the watcher has read the mod's folder are missed
        watcher.on('ready', () => print.log(`Watching ${modName}...`));

        watcher.on('error', watchError => {
            print.error(watchError);
            exitCode = 1;
        });
    }

    // The watchers keep vmb running
    return exitCode;
}

// Windows paths ignore case, and chokidar uses backslashes
function _key(file) {
    return path.fix(file).toLowerCase();
}

// The file's text, or null if it can't be read
function _readQuietly(file) {
    try {
        return fs.readFileSync(file, 'utf8');
    } catch {
        return null;
    }
}

// Whether config.json lists levels. False if it can't be read.
function _hasLevelsQuietly(modName) {
    try {
        return levelAdder.hasLevels(modName);
    } catch {
        return false;
    }
}

// --actions, or watch_actions, minus the ones turned off with --no-<action>
function _getActions() {
    return pickActions(listedActions(cl.get('actions'), config.get('watchActions')), action => cl.get('no-' + action));
}

// --actions sync,build replaces watch_actions for this run
export function listedActions(fromCommandLine, fromConfig) {
    if (fromCommandLine === undefined) {
        return fromConfig;
    }

    if (typeof fromCommandLine !== 'string' || !fromCommandLine.trim()) {
        throw new Error(`--actions needs a list, like --actions sync,build. The actions are: ${ACTIONS.join(', ')}`);
    }

    return fromCommandLine
        .split(',')
        .map(action => action.trim())
        .filter(action => action);
}

// Returns the enabled actions in run order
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

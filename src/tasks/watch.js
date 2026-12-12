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
import * as modPaths from '../tools/mod_paths.js';
import * as modGenerate from '../tools/mod_generate.js';
import * as sources from '../tools/sources.js';

// In run order. generate goes first since it writes files that build reads.
const ACTIONS = ['generate', 'build'];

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
        modGenerate.externalizeFlag();
    } catch (error) {
        print.error(error);
        return 1;
    }

    // Only build needs the Modding Tools
    let toolsDir = null;
    if (actions.includes('build')) {
        try {
            toolsDir = await modTools.getModToolsDir();
        } catch (error) {
            print.error(error);
            return 1;
        }
    }

    let isRunning = false;
    const queue = [];

    // What generate last wrote to sources.txt, levels.lua and levels.package, by file. Watch sees its own writes as changes,
    // and those mustn't start another run. A change someone else makes to them, like a vmb generate run by hand, still
    // does.
    const ownWrites = new Map();
    const rememberOwnWrites = modName => {
        for (const file of [
            sources.listFile(modName),
            levelAdder.levelsScriptFile(modName),
            modPaths.levelsPackage(modName)
        ]) {
            ownWrites.set(_key(file), _readQuietly(file));
        }
    };
    const isOwnWrite = file => ownWrites.has(file) && ownWrites.get(file) === _readQuietly(file);
    const runAction = async (action, modName) => {
        switch (action) {
            case 'generate':
                (await modGenerate.generateMod(modName)).forEach(line => print.log(line));
                break;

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
        try {
            if (await modTools.findContentDir()) {
                levelAdder.relinkLevels(modName).forEach(line => print.log(line));
            }
        } catch (relinkError) {
            print.error(relinkError);
            exitCode = 1;
        }

        for (const action of startActions(actions, action => cl.get('no-initial-' + action))) {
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

            // Toolcenter only compiles a level saved in the editor once its link is made again, so that doesn't wait for
            // generate and build
            try {
                if (await modTools.findContentDir()) {
                    levelAdder.relinkLevels(modName).forEach(line => print.log(line));
                }
            } catch (relinkError) {
                print.error(relinkError);
                exitCode = 1;
            }

            if (!queue.includes(modName)) {
                queue.push(modName);
            }

            if (!isRunning) {
                await runQueuedMods();
            }
        });

        watcher.on('all', (event, file) => changedFiles.add(_key(file)));

        watcher.on('error', watchError => {
            print.error(watchError);
            exitCode = 1;
        });

        // Changes made before the watcher has read the mod's folder are missed. The next mod waits, so each mod's
        // output stays together.
        await new Promise(resolve => watcher.once('ready', resolve));
        print.log(`Watching ${modName}...`);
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

// generate and build, minus the ones turned off with --no-generate and --no-build
function _getActions() {
    return pickActions(action => cl.get('no-' + action));
}

// The actions to run when watch starts: the ones that aren't turned off with --no-initial-generate and --no-initial-build
export function startActions(actions, isTurnedOff) {
    return actions.filter(action => !isTurnedOff(action));
}

// Returns the actions that aren't turned off, in run order
export function pickActions(isTurnedOff) {
    const picked = ACTIONS.filter(action => !isTurnedOff(action));

    if (picked.length === 0) {
        throw new Error('Leave out --no-generate or --no-build. With both, watch has nothing to do.');
    }

    return picked;
}

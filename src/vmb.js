import packageJson from '../package.json' with { type: 'json' };

import * as print from './print.js';

import * as path from './lib/path.js';

import * as cl from './modules/cl.js';
import * as config from './modules/config.js';
import * as cfg from './modules/cfg.js';
import * as taskManager from './modules/task_manager.js';

import { tasks } from './tasks.js';

import * as updater from './tools/updater.js';

// The last vmb that made Vermintide 1 mods
const VMB1_URL = `https://github.com/${updater.REPOSITORY}/releases/tag/1.9.1`;

// vmb driver. Returns the exit code.
export async function vmb(argv, configData) {
    // Read command line parameters
    cl.init(argv);

    // vmb.exe deletes what an update set aside
    if (process.pkg) {
        updater.removeAsideFiles(path.fix(path.dirname(process.execPath)));
    }

    // Early execution and exit for --version param
    if (cl.get('version')) {
        print.log(packageJson.version);
        return 0;
    }

    // Init tasks
    taskManager.init(tasks);

    // The command comes first, then its arguments
    const [taskName = '', ...plainArgs] = cl.get('_');
    cl.setPlainArgs(plainArgs);

    if (taskName && !taskManager.hasTask(taskName)) {
        print.error(`Unknown command "${taskName}". Run vmb help for the list.`);
        return 1;
    }

    const unknownFlags = cl.unknownFlags(taskName || 'help');
    if (unknownFlags.length > 0) {
        print.error(`vmb ${taskName || 'help'} doesn't take ${unknownFlags.join(', ')}. Run vmb help ${taskName}.`);
        return 1;
    }

    // vmb 1 picked the game with -g. vmb 2 only makes Vermintide 2 mods.
    const game = cl.get('game');
    if (game !== undefined) {
        if (String(game).trim() === '1') {
            print.error(`vmb only supports Vermintide 2 since v2.0.0. For Vermintide 1, use v1.9.1: ${VMB1_URL}`);
            return 1;
        }

        print.warn('-g and --game are deprecated. vmb only supports Vermintide 2 since v2.0.0.');
    }

    const isHelp = cl.get('help') || !taskName || taskName === 'help';

    // vmb.exe checks once a day for a new version while the command runs
    const notifiesUpdates = Boolean(process.pkg) && taskName !== 'self-update';
    const updateCheck = notifiesUpdates ? updater.startCheck() : null;

    const exitCode = await _runCommand(taskName, isHelp, configData);

    // Commands stop the check when they end, so it can't delay them. vmb watch keeps running, so it lets the check
    // finish.
    if (notifiesUpdates && !isHelp && taskName === 'watch') {
        updater.finishCheckLater(updateCheck, packageJson.version);
    } else if (notifiesUpdates) {
        updater.finishCheck(updateCheck, packageJson.version);
    }

    return exitCode;
}

// Runs the command. Returns its exit code.
async function _runCommand(taskName, isHelp, configData) {
    if (isHelp) {
        return await taskManager.runTask('help', taskName);
    }

    // Needs no .vmbrc or mods folder
    if (taskName === 'self-update') {
        return await taskManager.runTask('self-update');
    }

    // Read config from file or object
    try {
        await config.readData(configData);
    } catch (error) {
        print.error(error);
        return 2;
    }

    // Early execution and exit for config tasks
    if (taskName === 'config') {
        return await taskManager.runTask(taskName);
    }

    // Parse config data
    try {
        await config.parseData();
    } catch (error) {
        print.error(error);
        return 3;
    }

    // Init item cfg reader
    cfg.init();

    // Errors a command doesn't catch itself are printed like the others, with the stack only with --debug
    try {
        return await taskManager.runTask(taskName);
    } catch (error) {
        print.error(error);
        return 1;
    }
}

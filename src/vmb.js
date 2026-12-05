import * as print from './print.js';
import version from './version.js';

import * as cl from './modules/cl.js';
import * as config from './modules/config.js';
import * as cfg from './modules/cfg.js';
import * as taskManager from './modules/task_manager.js';

import { tasks } from './tasks.js';

// vmb driver
export async function vmb(argv, configData) {
    // Read command line parameters
    cl.init(argv);

    // Early execution and exit for --version param
    if (cl.get('version')) {
        console.log(version);
        return { exitCode: 0, finished: true };
    }

    // Init tasks
    taskManager.init(tasks);

    // The command comes first, then its arguments
    const [taskName = '', ...plainArgs] = cl.get('_');
    cl.setPlainArgs(plainArgs);

    if (taskName && !taskManager.hasTask(taskName)) {
        print.error(`Unknown command "${taskName}". Run vmb help for the list.`);
        return { exitCode: 1, finished: true };
    }

    const unknownFlags = cl.unknownFlags(taskName || 'help');
    if (unknownFlags.length > 0) {
        print.error(`vmb ${taskName || 'help'} doesn't take ${unknownFlags.join(', ')}. Run vmb help ${taskName}.`);
        return { exitCode: 1, finished: true };
    }

    // Early execution and exit for help task
    if (cl.get('help') || !taskName || taskName === 'help') {
        return await taskManager.runTask('help', taskName);
    }

    // Read config from file or object
    try {
        await config.readData(configData);
    } catch (error) {
        print.error(error);
        return { exitCode: 2, finished: true };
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
        return { exitCode: 3, finished: true };
    }

    // Init item cfg reader
    cfg.init();

    // Errors a command doesn't catch itself are printed like the others, with the stack only with --debug
    try {
        return await taskManager.runTask(taskName);
    } catch (error) {
        print.error(error);
        return { exitCode: 1, finished: true };
    }
}

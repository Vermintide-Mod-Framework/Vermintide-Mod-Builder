import * as print from '../print.js';

import * as cl from '../modules/cl.js';

import * as docs from '../tools/docs.js';

import version from '../version.js';

// vmb and vmb help print the home page, vmb help <topic> and vmb <command> --help a page
export default function taskHelp(taskName) {
    if (taskName === 'help') {
        taskName = cl.getPlainArgs()[0];
    }

    taskName ||= 'home';
    const page = docs.readPage(taskName);

    if (page === null) {
        print.error(`No help for "${taskName}". Topics: ${docs.topics().join(', ')}`);
        return { exitCode: 1, finished: true };
    }

    console.log(docs.toText(page));

    if (taskName === 'home') {
        console.log(`\nVermintide Mod Builder v${version}`);
    }

    return { exitCode: 0, finished: true };
}

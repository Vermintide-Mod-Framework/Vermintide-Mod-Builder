import packageJson from '../../package.json' with { type: 'json' };

import * as print from '../print.js';

import * as path from '../lib/path.js';

import * as cl from '../modules/cl.js';

import * as updater from '../tools/updater.js';

// Replaces vmb with the newest release from GitHub
export default async function taskSelfUpdate() {
    if (!process.pkg) {
        print.error('vmb self-update only works in vmb.exe. To update vmb run from source, use git.');
        return 1;
    }

    try {
        await updater.update(
            path.fix(path.dirname(process.execPath)),
            packageJson.version,
            Boolean(cl.get('pre')),
            line => print.log(line)
        );
    } catch (error) {
        print.error(error);
        return 1;
    }

    return 0;
}

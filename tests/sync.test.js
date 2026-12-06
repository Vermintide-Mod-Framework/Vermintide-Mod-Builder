// vmb sync when the Modding Tools Content isn't installed

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import * as cl from '../src/modules/cl.js';
import * as config from '../src/modules/config.js';
import taskSync from '../src/tasks/sync.js';
import * as levelAdder from '../src/tools/level_adder.js';
import { makeTempDir, removeTempDir, makeMod, writeFiles } from './helpers.js';

const MOD = 'test_mod';

let dir;
beforeEach(() => {
    dir = makeTempDir();
    makeMod(`${dir}/mods/${MOD}`, MOD);
});
afterEach(() => removeTempDir(dir));

// Runs vmb sync with a Content folder that doesn't exist
async function runSync(args = []) {
    cl.init(['sync', ...args]);
    await config.readData({
        mods_dir: `${dir}/mods`,
        template_dir: `${dir}/template`,
        use_fallback: true,
        fallback_content_dir: `${dir}/no_content/`
    });
    await config.parseData();
    config.set('contentDir', undefined);

    return taskSync();
}

test('vmb sync does nothing without the Content, and succeeds', async () => {
    assert.equal(await runSync([MOD]), 0);
    assert.equal(await runSync(), 0);

    writeFiles(`${dir}/mods/${MOD}`, { 'config.json': JSON.stringify({ levels: { my_level: {} } }) });

    assert.equal(await runSync([MOD]), 0);
    assert.ok(!fs.existsSync(levelAdder.levelsScriptFile(MOD)));
});

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import * as cl from '../src/modules/cl.js';
import * as cfg from '../src/modules/cfg.js';
import * as config from '../src/modules/config.js';
import * as modTools from '../src/tools/mod_tools.js';
import { makeTempDir, writeFiles, removeTempDir } from './helpers.js';

let dir;
beforeEach(() => {
    dir = makeTempDir();
    config.set('modsDir', dir);
    cl.init([]);
    cfg.init();
});
afterEach(() => removeTempDir(dir));

test("getBundleDir reads the content folder from the mod's .cfg", async () => {
    writeFiles(dir, { 'my_mod/itemV2.cfg': 'title = "My Mod";\ncontent = "bundleBeta";\n' });

    assert.equal(await modTools.getBundleDir('my_mod'), `${dir}/my_mod/bundleBeta`);
});

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import * as cl from '../src/modules/cl.js';
import * as config from '../src/modules/config.js';
import { makeTempDir, removeTempDir } from './helpers.js';

let dir;
beforeEach(() => {
    dir = makeTempDir();
    fs.mkdirSync(`${dir}/mods`);
});
afterEach(() => removeTempDir(dir));

async function load(data, args = []) {
    cl.init(['build', ...args]);
    await config.readData({ template_dir: `${dir}/template`, ...data });
    await config.parseData();
}

test('missing .vmbrc values get their defaults', async () => {
    await load({ mods_dir: `${dir}/mods` });

    assert.equal(config.get('modsDir'), `${dir}/mods`);
    assert.equal(config.get('tempDir'), `${dir}/mods/.temp`);
    assert.deepEqual(config.get('watchActions'), ['sync', 'resolve', 'build', 'refresh']);
    assert.equal(config.get('useFallback'), false);
});

test('command-line flags win over .vmbrc, and .vmbrc applies when they are not given', async () => {
    fs.mkdirSync(`${dir}/other`);
    await load({ mods_dir: `${dir}/mods`, use_fallback: true }, ['--folder', `${dir}/other`, '--source']);

    assert.equal(config.get('modsDir'), `${dir}/other`);
    assert.equal(config.get('useFallback'), true);
    assert.equal(config.get('copySource'), true);
});

test('a value of the wrong type is an error', async () => {
    await assert.rejects(
        load({ mods_dir: `${dir}/mods`, use_fallback: 'yes' }),
        /"use_fallback" must be of type boolean/
    );
});

test('ignored_dirs_per_mod with folders in it says where it moved', async () => {
    await assert.rejects(
        load({ mods_dir: `${dir}/mods`, ignored_dirs_per_mod: ['art'] }),
        /is now "ignored_dirs" in each mod's config\.json/
    );
    await load({ mods_dir: `${dir}/mods`, ignored_dirs_per_mod: [] });
});

test("a mods folder that doesn't exist is an error", async () => {
    await assert.rejects(load({ mods_dir: `${dir}/nope` }), /doesn't exist/);
});

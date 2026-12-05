import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import * as config from '../src/modules/config.js';
import * as builder from '../src/tools/builder.js';
import { makeTempDir, writeFiles, exists, removeTempDir } from './helpers.js';

const IMAGE = Buffer.from(Array.from({ length: 256 }, (_, i) => i));

let dir, modDir;
beforeEach(() => {
    dir = makeTempDir();
    modDir = `${dir}/my_mod`;
    config.set('includeDotFiles', false, 'modsDir', dir);
});
afterEach(() => removeTempDir(dir));

test('copySource skips bundle folders, ignored_dirs, previews, top-level .cfg files and dot files', async () => {
    writeFiles(modDir, {
        'config.json': '{ "ignored_dirs": ["art"] }',
        'itemV2.cfg': 'title = "x";',
        'scripts/mods/my_mod/my_mod.lua': 'lua',
        'scripts/settings.cfg': 'kept, not at the top',
        'art/model.blend': 'skipped',
        'bundleV2/abc.mod_bundle': 'skipped',
        '.git/HEAD': 'skipped'
    });
    fs.writeFileSync(`${modDir}/item_preview.png`, IMAGE);
    fs.mkdirSync(`${modDir}/textures`);
    fs.writeFileSync(`${modDir}/textures/icon.png`, IMAGE);

    await builder.copySource('my_mod', `${modDir}/bundleV2`, [`${modDir}/bundleV2`], [`${modDir}/item_preview.png`]);

    const source = `${modDir}/bundleV2/source`;
    assert.ok(exists(source, 'scripts/mods/my_mod/my_mod.lua'));
    assert.ok(exists(source, 'scripts/settings.cfg'));
    assert.ok(exists(source, 'config.json'));
    assert.deepEqual(fs.readFileSync(`${source}/textures/icon.png`), IMAGE);

    for (const skipped of ['itemV2.cfg', 'item_preview.png', 'art', 'bundleV2', '.git']) {
        assert.ok(!exists(source, skipped), skipped);
    }
});

test('cleanBundleDir removes bundles, .stream and .mod files, and nothing else', async () => {
    writeFiles(dir, {
        'bundleV2/abc.mod_bundle': 'x',
        'bundleV2/abc.stream': 'x',
        'bundleV2/my_mod.mod': 'x',
        'bundleV2/readme.txt': 'x'
    });

    await builder.cleanBundleDir(`${dir}/bundleV2`);

    assert.deepEqual(fs.readdirSync(`${dir}/bundleV2`), ['readme.txt']);
});

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import * as modConfig from '../src/tools/mod_config.js';
import { makeTempDir, writeFiles, read, removeTempDir } from './helpers.js';

let dir;
beforeEach(() => {
    dir = makeTempDir();
});
afterEach(() => removeTempDir(dir));

test('a mod without config.json has empty sections', () => {
    assert.deepEqual(modConfig.read(dir), { levels: {}, resolve: {}, ignored_dirs: [] });
});

test('missing sections are read as empty, and the others as they are', () => {
    writeFiles(dir, { 'config.json': '{ "levels": { "my_level": {} } }' });

    assert.deepEqual(modConfig.read(dir), { levels: { my_level: {} }, resolve: {}, ignored_dirs: [] });
});

test('create writes the empty sections once', () => {
    assert.equal(modConfig.create(dir), true);
    assert.equal(read(dir, 'config.json'), '{\n\t"levels": {},\n\t"resolve": {},\n\t"ignored_dirs": []\n}\n');

    writeFiles(dir, { 'config.json': '{ "levels": { "kept": {} } }' });
    assert.equal(modConfig.create(dir), false);
    assert.deepEqual(modConfig.read(dir).levels, { kept: {} });
});

test('write and read give back the same config', () => {
    const config = { levels: { a: {}, b: {} }, resolve: { ignore: ['units/**'] }, ignored_dirs: ['art'] };

    modConfig.write(dir, config);
    assert.deepEqual(modConfig.read(dir), config);
});

test('ignored_dirs are absolute, and must be a list of folders', () => {
    writeFiles(dir, { 'config.json': '{ "ignored_dirs": ["art", "docs/drafts"] }' });
    assert.deepEqual(modConfig.ignoredDirs(dir), [`${dir}/art`, `${dir}/docs/drafts`]);

    writeFiles(dir, { 'config.json': '{ "ignored_dirs": "art" }' });
    assert.throws(() => modConfig.ignoredDirs(dir), /must be a list of folders/);
});

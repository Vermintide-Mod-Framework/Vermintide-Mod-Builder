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
    assert.deepEqual(modConfig.read(dir), { levels: {}, resolve: {} });
});

test('missing sections are read as empty, and the others as they are', () => {
    writeFiles(dir, { 'config.json': '{ "levels": { "my_level": {} } }' });

    assert.deepEqual(modConfig.read(dir), { levels: { my_level: {} }, resolve: {} });
});

test('create writes the empty sections once', () => {
    assert.equal(modConfig.create(dir), true);
    assert.equal(read(dir, 'config.json'), '{\n\t"levels": {},\n\t"resolve": {}\n}\n');

    writeFiles(dir, { 'config.json': '{ "levels": { "kept": {} } }' });
    assert.equal(modConfig.create(dir), false);
    assert.deepEqual(modConfig.read(dir).levels, { kept: {} });
});

test('write and read give back the same config', () => {
    const config = { levels: { a: {}, b: {} }, resolve: { ignore: ['units/**'] } };

    modConfig.write(dir, config);
    assert.deepEqual(modConfig.read(dir), config);
});

const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const modConfig = require('../scripts/tools/mod_config');
const { makeTempDir, writeFiles, read, removeTempDir } = require('./helpers');

let dir;
beforeEach(() => { dir = makeTempDir(); });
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
    let config = { levels: { a: {}, b: {} }, resolve: { ignore: ['units/**'] } };

    modConfig.write(dir, config);
    assert.deepEqual(modConfig.read(dir), config);
});

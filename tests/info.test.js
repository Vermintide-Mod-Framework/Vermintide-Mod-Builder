import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { levelsLine } from '../src/tasks/info.js';
import { makeTempDir, writeFiles, removeTempDir } from './helpers.js';

let dir;
beforeEach(() => {
    dir = makeTempDir();
});
afterEach(() => removeTempDir(dir));

test('info lists the levels in config.json', () => {
    writeFiles(dir, { 'config.json': '{ "levels": { "inn": {}, "cellar": {} } }' });

    assert.equal(levelsLine(dir), 'Levels: inn, cellar');
});

test('info says when a mod has no levels', () => {
    assert.equal(levelsLine(dir), 'No levels');
});

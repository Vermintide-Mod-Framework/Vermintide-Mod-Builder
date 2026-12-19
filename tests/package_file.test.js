import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import * as packageFile from '../src/lib/package_file.js';
import { makeTempDir, writeFiles, read, removeTempDir } from './helpers.js';

let dir;
beforeEach(() => {
    dir = makeTempDir();
});
afterEach(() => removeTempDir(dir));

test('addToList skips an entry that is listed, but not one in a comment', () => {
    writeFiles(dir, { 'a.package': 'lua = [\n\t"a", /* "b" */\n]\n' });

    assert.equal(packageFile.addToList(`${dir}/a.package`, 'lua', 'a'), false);
    assert.equal(packageFile.addToList(`${dir}/a.package`, 'lua', 'b'), true);
    assert.equal(read(dir, 'a.package'), 'lua = [\n\t"a", /* "b" */\n\t"b"\n]\n');
});

test("addToList names a file it can't read", () => {
    writeFiles(dir, { 'a.package': 'lua = [\n' });

    assert.throws(() => packageFile.addToList(`${dir}/a.package`, 'lua', 'a'), /Can't read ".*a\.package": /);
});

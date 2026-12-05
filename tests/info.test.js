import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { levelLines } from '../src/tasks/info.js';
import * as levelAdder from '../src/tools/level_adder.js';
import * as sources from '../src/tools/sources.js';
import { makeTempDir, writeFiles, removeTempDir, makeContent, makeMod } from './helpers.js';

let dir, content, modDir;
beforeEach(() => {
    dir = makeTempDir();
    content = `${dir}/content`;
    modDir = `${dir}/mods/my_mod`;
    makeContent(content);
    makeMod(modDir, 'my_mod');
});
afterEach(() => removeTempDir(dir));

test('info says when a mod has no levels', () => {
    assert.deepEqual(levelLines([], content, modDir, 'my_mod'), ['No levels']);
});

test('info lists the levels, and what each is missing in the Content', () => {
    levelAdder.addLevel(content, modDir, 'my_mod', 'inn');
    levelAdder.addLevel(content, modDir, 'my_mod', 'cellar');
    fs.unlinkSync(`${content}/resource_packages/levels/my_mod/cellar.package`);

    assert.deepEqual(levelLines(['inn', 'cellar'], content, modDir, 'my_mod'), [
        'Levels:',
        '  inn - set up in the Content',
        '  cellar - missing in the Content: level package. Run vmb sync my_mod'
    ]);
});

test('info lists the levels without the Content check when the Content was not found', () => {
    assert.deepEqual(levelLines(['inn'], null, modDir, 'my_mod'), ['Levels:', '  inn']);
});

test('the sources.txt count skips blank lines, and is null without the file', () => {
    assert.equal(sources.listedCount(modDir), null);

    writeFiles(modDir, { 'sources.txt': 'global.script_flow_nodes\nunits/a.unit\n\n' });
    assert.equal(sources.listedCount(modDir), 2);
});

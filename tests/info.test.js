import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import * as config from '../src/modules/config.js';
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
    config.set('modsDir', `${dir}/mods`, 'contentDir', content);
});
afterEach(() => removeTempDir(dir));

test('info says when a mod has no levels', () => {
    assert.deepEqual(levelLines('my_mod', []), ['No levels']);
});

test('info lists the levels, and what each is missing in the Content', () => {
    levelAdder.addLevel('my_mod', 'inn');
    levelAdder.addLevel('my_mod', 'cellar');
    fs.unlinkSync(`${content}/resource_packages/levels/my_mod/cellar.package`);

    assert.deepEqual(levelLines('my_mod', ['inn', 'cellar']), [
        'Levels:',
        '  inn',
        '  cellar - missing from the Modding Tools Content (level package). Run vmb generate my_mod.'
    ]);
});

test('info lists the levels without the Content check when the Content was not found', () => {
    config.set('contentDir', undefined);

    assert.deepEqual(levelLines('my_mod', ['inn']), ['Levels:', '  inn']);
});

test('the sources.txt count skips blank lines, and is null without the file', () => {
    assert.equal(sources.listedCount('my_mod'), null);

    writeFiles(modDir, { 'sources.txt': 'global.script_flow_nodes\nunits/a.unit\n\n' });
    assert.equal(sources.listedCount('my_mod'), 2);
});

// vmb generate when the Modding Tools Content isn't installed

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import * as cl from '../src/modules/cl.js';
import * as config from '../src/modules/config.js';
import taskGenerate from '../src/tasks/generate.js';
import * as levelAdder from '../src/tools/level_adder.js';
import { makeTempDir, removeTempDir, makeMod, writeFiles } from './helpers.js';

const MOD = 'test_mod';

let dir;
beforeEach(() => {
    dir = makeTempDir();
    makeMod(`${dir}/mods/${MOD}`, MOD);
});
afterEach(() => removeTempDir(dir));

// Runs vmb generate with a Content folder that doesn't exist
async function runSync(args = []) {
    cl.init(['generate', ...args]);
    await config.readData({
        mods_dir: `${dir}/mods`,
        template_dir: `${dir}/template`,
        use_fallback: true,
        fallback_content_dir: `${dir}/no_content/`
    });
    await config.parseData();
    config.set('contentDir', undefined);

    return taskGenerate();
}

test("without the Content, vmb generate writes the mod's files and succeeds", async () => {
    assert.equal(await runSync([MOD]), 0);
    assert.equal(await runSync(), 0);
    // bundle_dependencies is off
    assert.ok(!fs.existsSync(`${dir}/mods/${MOD}/sources.txt`));

    writeFiles(`${dir}/mods/${MOD}`, {
        'config.json': JSON.stringify({ levels: { my_level: {} } }),
        [`levels/${MOD}/my_level/world.level`]: ''
    });

    assert.equal(await runSync([MOD]), 0);
    assert.ok(fs.existsSync(levelAdder.levelsScriptFile(MOD)));
    assert.match(
        fs.readFileSync(`${dir}/mods/${MOD}/resource_packages/${MOD}/levels.package`, 'utf8'),
        /level = \[\n\t"levels\/test_mod\/my_level\/world"\n\]/
    );
});

test('vmb generate deletes levels.package once the mod has no levels', async () => {
    const levelsPackage = `${dir}/mods/${MOD}/resource_packages/${MOD}/levels.package`;
    writeFiles(`${dir}/mods/${MOD}`, { [`resource_packages/${MOD}/levels.package`]: 'level = [ "a" ]' });

    assert.equal(await runSync([MOD]), 0);
    assert.ok(!fs.existsSync(levelsPackage));
});

test('vmb generate refuses both --externalize and --no-externalize', async () => {
    assert.equal(await runSync([MOD, '--externalize', '--no-externalize']), 1);
});

test('vmb generate writes sources.txt only with bundle_dependencies on', async () => {
    const sourcesFile = `${dir}/mods/${MOD}/sources.txt`;

    assert.equal(await runSync([MOD]), 0);
    assert.ok(!fs.existsSync(sourcesFile));

    writeFiles(`${dir}/mods/${MOD}`, { 'config.json': JSON.stringify({ generate: { bundle_dependencies: true } }) });
    assert.equal(await runSync([MOD]), 0);
    assert.ok(fs.existsSync(sourcesFile));
});

test('vmb generate stops when externalizing is on and bundling is off', async () => {
    writeFiles(`${dir}/mods/${MOD}`, {
        'config.json': JSON.stringify({ levels: { my_level: {} }, generate: { externalize_dependencies: true } })
    });

    assert.equal(await runSync([MOD]), 1);
});

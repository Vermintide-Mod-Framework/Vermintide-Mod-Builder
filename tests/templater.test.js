import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import * as config from '../src/modules/config.js';
import * as pfs from '../src/lib/pfs.js';
import * as templater from '../src/tools/templater.js';
import { makeTempDir, writeFiles, read, removeTempDir } from './helpers.js';

// Every byte value, so any transcoding changes it
const IMAGE = Buffer.from(Array.from({ length: 512 }, (_, i) => i % 256));

let dir;
beforeEach(() => {
    dir = makeTempDir();
});
afterEach(() => removeTempDir(dir));

test('create copies binary template files unchanged and fills in the name in text files', async () => {
    const templateDir = `${dir}/template`;
    writeFiles(templateDir, {
        'scripts/mods/%%name/%%name.lua': 'local mod = get_mod("%%name")\n',
        'core/core.lua': '-- %%name stays\n'
    });
    fs.writeFileSync(`${templateDir}/item_preview.png`, IMAGE);
    fs.writeFileSync(`${templateDir}/core/core.png`, IMAGE);

    const settings = {
        templateDir,
        modsDir: `${dir}/mods`,
        itemPreview: 'item_preview.png',
        templateName: '%%name',
        templateTitle: '%%title',
        templateDescription: '%%description',
        coreSrc: [`${templateDir}/core/**`],
        modSrc: [`${templateDir}/**`, `!${templateDir}/core/**`]
    };
    config.set(...Object.entries(settings).flat(1));

    await templater.copyTemplate({ name: 'my_mod', title: 'My Mod', description: '' });

    const modDir = `${dir}/mods/my_mod`;
    assert.deepEqual(fs.readFileSync(`${modDir}/item_preview.png`), IMAGE);
    assert.deepEqual(fs.readFileSync(`${modDir}/core/core.png`), IMAGE);
    assert.equal(read(modDir, 'scripts/mods/my_mod/my_mod.lua'), 'local mod = get_mod("my_mod")\n');
    assert.equal(read(modDir, 'core/core.lua'), '-- %%name stays\n');
});

test('copyIfDoesntExist copies binary files unchanged', async () => {
    fs.writeFileSync(`${dir}/a.png`, IMAGE);

    await pfs.copyIfDoesntExist(`${dir}/a.png`, `${dir}/sub/b.png`);

    assert.deepEqual(fs.readFileSync(`${dir}/sub/b.png`), IMAGE);
});

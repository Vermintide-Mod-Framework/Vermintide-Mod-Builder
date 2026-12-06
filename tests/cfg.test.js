import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import * as cfg from '../src/modules/cfg.js';
import * as config from '../src/modules/config.js';
import * as libconfig from '../src/lib/libconfig.js';
import { makeTempDir, removeTempDir } from './helpers.js';

const CFG = libconfig.parse(
    [
        'title = "My Mod";',
        'description = "A mod; with a semicolon";',
        'content = "bundleV2";',
        'visibility = "private";',
        'published_id = 3851226998L;',
        'tags = [ ];'
    ].join('\n')
);

let dir;
beforeEach(() => {
    dir = makeTempDir();
});
afterEach(() => removeTempDir(dir));

test('getValue reads strings and numbers, and null for keys that are missing', () => {
    assert.equal(cfg.getValue(CFG, 'title', 'string'), 'My Mod');
    assert.equal(cfg.getValue(CFG, 'description', 'string'), 'A mod; with a semicolon');
    assert.equal(cfg.getValue(CFG, 'published_id', 'number'), '3851226998');
    assert.equal(cfg.getValue(CFG, 'language', 'string'), null);
    assert.equal(cfg.getValue(CFG, 'title', 'number'), null);
});

test('getMappedValue reads vmb names, and throws for missing values', () => {
    assert.equal(cfg.getMappedValue('itemV2.cfg', CFG, 'bundleDir'), 'bundleV2');
    assert.throws(() => cfg.getMappedValue('itemV2.cfg', CFG, 'itemPreview'), /No 'preview' value specified/);
});

test('a .cfg vmb writes reads back the same, with quotes, backslashes and line breaks in it', async () => {
    config.set('itemPreview', 'item_preview.png', 'defaultBundleDir', 'bundleV2');
    const params = {
        filePath: `${dir}/itemV2.cfg`,
        title: 'The "Big" Mod',
        description: 'C:\\path\\to\nsecond line\tand a tab',
        language: 'english',
        visibility: 'private',
        tags: 'Tools; "Quoted"'
    };

    await cfg.writeFile(params);
    const settings = await cfg.readFile(params.filePath);

    assert.equal(settings.title, params.title);
    assert.equal(settings.description, params.description);
    assert.equal(settings.content, 'bundleV2');
    assert.deepEqual(settings.tags, ['Tools', '"Quoted"']);
});

test("readFile names the file and the line when it isn't valid", async () => {
    fs.writeFileSync(`${dir}/itemV2.cfg`, 'title = "My Mod";\ndescription = "unclosed;\n');

    await assert.rejects(cfg.readFile(`${dir}/itemV2.cfg`), /Can't read ".*itemV2\.cfg": Unclosed string on line 2/);
});

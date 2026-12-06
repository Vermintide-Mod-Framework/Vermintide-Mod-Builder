import childProcess from 'node:child_process';
import fs from 'node:fs';
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { vmb } from '../src/vmb.js';
import { makeTempDir, writeFiles, read, exists, removeTempDir, fakeProcess } from './helpers.js';

let dir, started;
beforeEach(() => {
    dir = makeTempDir();
    started = [];
    fs.mkdirSync(`${dir}/mods`);
    writeFiles(dir, {
        'template/item_preview.png': 'png',
        'sdk/sdk/engine/win64/dev/stingray_win64_dev_x64.exe': 'exe',
        'sdk/ugc_uploader/ugc_tool.exe': 'exe'
    });
});
afterEach(() => removeTempDir(dir));

// The compiler writes a bundle. The uploader makes the Workshop item and writes its id to the .cfg. Then the browser
// fails to open.
function fakeTools(t) {
    t.mock.method(childProcess, 'spawn', (exe, args) =>
        fakeProcess(process => {
            started.push(exe.split(/[/\\]/).pop());
            const argument = name => args[args.indexOf(name) + 1];

            if (exe.endsWith('stingray_win64_dev_x64.exe')) {
                writeFiles(argument('--data-dir'), {
                    'processed_bundles.csv': 'bundle,resource,type,bytes\na,r,t,10\n'
                });
                writeFiles(argument('--bundle-dir'), { '0123abcd': 'bundle' });
                process.emit('close', 0);
            } else if (exe.endsWith('ugc_tool.exe')) {
                // The real uploader rewrites the .cfg with ; after every line, and the id ending with L
                fs.appendFileSync(argument('-c'), ';\npublished_id = 123456L;\n');
                process.emit('close', 0);
            } else {
                process.emit('error', new Error('no browser'));
            }
        })
    );

    for (const method of ['log', 'warn', 'error']) {
        t.mock.method(console, method, () => {});
    }
}

const settings = () => ({
    mods_dir: `${dir}/mods`,
    template_dir: `${dir}/template`,
    use_fallback: true,
    fallback_tools_dir: `${dir}/sdk/`
});

test('create keeps the mod and its Workshop id when a step after the upload fails', async t => {
    fakeTools(t);
    await vmb(['create', 'my_mod'], settings());
    t.mock.restoreAll();

    assert.deepEqual(started, ['ugc_tool.exe', 'rundll32']);
    assert.ok(exists(dir, 'mods/my_mod'), "the mod's folder is gone");
    assert.match(read(dir, 'mods/my_mod/itemV2.cfg'), /published_id = 123456L;/);
});

test('publish keeps the Workshop id when a step after the upload fails', async t => {
    writeFiles(dir, { 'mods/my_mod/my_mod.mod': 'mod', 'mods/my_mod/scripts/mods/my_mod/my_mod.lua': 'lua' });
    fakeTools(t);
    await vmb(['publish', 'my_mod'], settings());
    t.mock.restoreAll();

    assert.deepEqual(started, ['stingray_win64_dev_x64.exe', 'ugc_tool.exe', 'rundll32']);
    assert.ok(exists(dir, 'mods/my_mod/itemV2.cfg'), 'the .cfg with the id is gone');
    assert.match(read(dir, 'mods/my_mod/itemV2.cfg'), /published_id = 123456L;/);
});

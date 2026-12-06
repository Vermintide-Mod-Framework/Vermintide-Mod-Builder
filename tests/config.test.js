import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import * as cl from '../src/modules/cl.js';
import * as config from '../src/modules/config.js';
import taskConfig from '../src/tasks/config.js';
import { makeTempDir, removeTempDir } from './helpers.js';

let dir;
beforeEach(() => {
    dir = makeTempDir();
    fs.mkdirSync(`${dir}/mods`);
});
afterEach(() => removeTempDir(dir));

async function load(data, args = []) {
    cl.init(['build', ...args]);
    await config.readData({ template_dir: `${dir}/template`, ...data });
    await config.parseData();
}

test('missing .vmbrc values get their defaults', async () => {
    await load({ mods_dir: `${dir}/mods` });

    assert.equal(config.get('modsDir'), `${dir}/mods`);
    assert.equal(config.get('tempDir'), `${dir}/mods/.temp`);
    assert.deepEqual(config.get('watchActions'), ['sync', 'resolve', 'build']);
    assert.equal(config.get('useFallback'), false);
});

test('command-line flags win over .vmbrc, and .vmbrc applies when they are not given', async () => {
    fs.mkdirSync(`${dir}/other`);
    await load({ mods_dir: `${dir}/mods`, use_fallback: true }, ['--folder', `${dir}/other`, '--source']);

    assert.equal(config.get('modsDir'), `${dir}/other`);
    assert.equal(config.get('useFallback'), true);
    assert.equal(config.get('copySource'), true);
});

test('a value of the wrong type is an error', async () => {
    await assert.rejects(
        load({ mods_dir: `${dir}/mods`, use_fallback: 'yes' }),
        /"use_fallback" must be of type boolean/
    );
});

test('ignored_dirs_per_mod with folders in it says where it moved', async () => {
    await assert.rejects(
        load({ mods_dir: `${dir}/mods`, ignored_dirs_per_mod: ['art'] }),
        /is now "ignored_dirs" in each mod's config\.json/
    );
    await load({ mods_dir: `${dir}/mods`, ignored_dirs_per_mod: [] });
});

test('a vmb 1 .vmbrc keeps its Vermintide 2 settings under their own keys, and loses the Vermintide 1 ones', async () => {
    const vmb1 = {
        mods_dir: `${dir}/mods`,
        template_dir: `${dir}/template`,
        game: 2,
        game_id1: '235540',
        game_id2: '552500',
        tools_id1: '718610',
        tools_id2: '999999',
        fallback_tools_dir1: 'C:/Vermintide Mod Tools/',
        fallback_tools_dir2: 'C:/Program Files (x86)/Steam/steamapps/common/Vermintide 2 Modding Tools/',
        fallback_steamapps_dir2: 'D:/Steam/steamapps/',
        bundle_extension1: '',
        bundle_extension2: '.mod_bundle',
        use_new_format1: false,
        use_new_format2: true
    };
    fs.writeFileSync(`${dir}/.vmbrc`, JSON.stringify(vmb1));

    cl.init(['build', '--rc', dir]);
    await config.readData();
    await config.parseData();

    const written = JSON.parse(fs.readFileSync(`${dir}/.vmbrc`, 'utf8'));
    assert.deepEqual(written, {
        mods_dir: `${dir}/mods`,
        template_dir: `${dir}/template`,
        game_id: '552500',
        tools_id: '999999',
        fallback_steamapps_dir: 'D:/Steam/steamapps/'
    });

    // vmb 1's own default for the Modding Tools folder was wrong, so the setting gets vmb 2's
    assert.equal(config.get('fallbackToolsDir'), 'C:/Program Files (x86)/Steam/steamapps/common/Vermintide 2 SDK/');
    assert.equal(config.get('toolsId'), '999999');
});

test('a setting vmb 2 already wrote wins over its vmb 1 key', () => {
    const data = { tools_id: '866060', tools_id2: '999999', mods_dir: 'mods' };

    assert.deepEqual(config.migrateVmb1Data(data), [`Updated .vmbrc from vmb 1: removed tools_id2`]);
    assert.deepEqual(data, { tools_id: '866060', mods_dir: 'mods' });
    assert.deepEqual(config.migrateVmb1Data(data), []);
});

test("a mods folder that doesn't exist is an error", async () => {
    await assert.rejects(load({ mods_dir: `${dir}/nope` }), /doesn't exist/);
});

// Runs vmb config with a .vmbrc in the test folder and returns its exit code and the file afterwards
async function runConfig(rcData, args) {
    fs.writeFileSync(`${dir}/.vmbrc`, JSON.stringify(rcData));
    cl.init(['config', '--rc', dir, ...args]);
    await config.readData();

    const exitCode = await taskConfig();

    return { exitCode, saved: JSON.parse(fs.readFileSync(`${dir}/.vmbrc`, 'utf8')) };
}

test('vmb config saves text and true/false settings, and null puts back the default', async () => {
    const { exitCode, saved } = await runConfig({ mods_dir: 'old', template_dir: 'my_template', use_fallback: true }, [
        '--mods_dir=new',
        '--use_fallback=false',
        '--copy_source_code',
        '--template_dir=null',
        '--game_id=123'
    ]);

    assert.equal(exitCode, 0);
    assert.equal(saved.mods_dir, 'new');
    assert.equal(saved.use_fallback, false);
    assert.equal(saved.copy_source_code, true);
    assert.equal(saved.template_dir, '.template-vmf');
    assert.equal(saved.game_id, '123');
});

test("vmb config saves nothing and fails when a setting is a list it can't set", async () => {
    const { exitCode, saved } = await runConfig({ mods_dir: 'old' }, ['--mods_dir=new', '--source_dirs=x']);

    assert.equal(exitCode, 1);
    assert.equal(saved.mods_dir, 'old');
});

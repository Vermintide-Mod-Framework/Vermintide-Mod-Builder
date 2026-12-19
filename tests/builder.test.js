import childProcess from 'node:child_process';
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';

import * as cl from '../src/modules/cl.js';
import * as cfg from '../src/modules/cfg.js';
import * as config from '../src/modules/config.js';
import * as builder from '../src/tools/builder.js';
import { makeTempDir, writeFiles, exists, removeTempDir, fakeProcess } from './helpers.js';

const IMAGE = Buffer.from(Array.from({ length: 256 }, (_, i) => i));

let dir, modDir;
beforeEach(() => {
    dir = makeTempDir();
    modDir = `${dir}/my_mod`;
    config.set('includeDotFiles', false, 'modsDir', dir);
});
afterEach(() => removeTempDir(dir));

// Stands in for the compiler: it writes a bundle and its list of processed bundles. Any other program vmb starts, like
// REG, writes nothing.
function fakeCompiler(args) {
    if (args.includes('--data-dir')) {
        const argument = name => args[args.indexOf(name) + 1];
        writeFiles(argument('--data-dir'), { 'processed_bundles.csv': 'bundle,resource,type,bytes\nabc,r,t,10\n' });
        writeFiles(argument('--bundle-dir'), { '0123abcd': 'bundle' });
    }

    return fakeProcess(process => process.emit('close', 0));
}

test('copySource skips bundle folders, ignored_dirs, previews, top-level .cfg files and dot files', async () => {
    writeFiles(modDir, {
        'config.json': '{ "ignored_dirs": ["art"] }',
        'itemV2.cfg': 'title = "x";',
        'scripts/mods/my_mod/my_mod.lua': 'lua',
        'scripts/settings.cfg': 'kept, not at the top',
        'art/model.blend': 'skipped',
        'bundleV2/abc.mod_bundle': 'skipped',
        '.git/HEAD': 'skipped'
    });
    fs.writeFileSync(`${modDir}/item_preview.png`, IMAGE);
    fs.mkdirSync(`${modDir}/textures`);
    fs.writeFileSync(`${modDir}/textures/icon.png`, IMAGE);

    await builder.copySource('my_mod', `${modDir}/bundleV2`, [`${modDir}/bundleV2`], [`${modDir}/item_preview.png`]);

    const source = `${modDir}/bundleV2/source`;
    assert.ok(exists(source, 'scripts/mods/my_mod/my_mod.lua'));
    assert.ok(exists(source, 'scripts/settings.cfg'));
    assert.ok(exists(source, 'config.json'));
    assert.deepEqual(fs.readFileSync(`${source}/textures/icon.png`), IMAGE);

    for (const skipped of ['itemV2.cfg', 'item_preview.png', 'art', 'bundleV2', '.git']) {
        assert.ok(!exists(source, skipped), skipped);
    }
});

test('a build with --source copies the source next to the bundles', async t => {
    cl.init(['build']);
    await config.readData({ mods_dir: dir, template_dir: dir });
    await config.parseData();
    cfg.init();
    writeFiles(modDir, { 'my_mod.mod': 'mod', 'scripts/mods/my_mod/my_mod.lua': 'lua' });

    // The compiler writes a bundle and its list of processed bundles
    t.mock.method(childProcess, 'spawn', (exe, args) => fakeCompiler(args));

    await builder.buildMod(`${dir}/sdk`, 'my_mod', { copySource: true });

    assert.ok(exists(modDir, 'bundleV2/0123abcd.mod_bundle'));
    assert.ok(exists(modDir, 'bundleV2/source/scripts/mods/my_mod/my_mod.lua'));
});

test("the bundle folder gets the new build even when the Workshop folder's old files can't be deleted", async t => {
    cl.init(['build']);
    await config.readData({
        mods_dir: dir,
        template_dir: dir,
        use_fallback: true,
        fallback_steamapps_dir: `${dir}/steamapps/`
    });
    await config.parseData();
    cfg.init();
    writeFiles(modDir, { 'my_mod.mod': 'mod', 'bundleV2/old.mod_bundle': 'old' });

    // The Workshop folder's old bundle is open in another program, so deleting it fails
    writeFiles(dir, { 'steamapps/workshop/content/552500/123/locked.mod_bundle': 'old' });
    const unlink = fsPromises.unlink;
    t.mock.method(fsPromises, 'unlink', file =>
        String(file).endsWith('locked.mod_bundle')
            ? Promise.reject(
                  Object.assign(new Error(`EBUSY: resource busy or locked, unlink '${file}'`), { code: 'EBUSY' })
              )
            : unlink(file)
    );
    syncBuiltinESMExports();
    t.after(() => {
        t.mock.restoreAll();
        syncBuiltinESMExports();
    });

    t.mock.method(childProcess, 'spawn', (exe, args) => fakeCompiler(args));

    await assert.rejects(builder.buildMod(`${dir}/sdk`, 'my_mod', { makeWorkshopCopy: true, modId: '123' }));

    assert.deepEqual(fs.readdirSync(`${modDir}/bundleV2`).sort(), ['0123abcd.mod_bundle', 'my_mod.mod']);
});

test("a build doesn't change the mod's own files, only its bundle folder", async t => {
    cl.init(['build']);
    await config.readData({ mods_dir: dir, template_dir: dir });
    await config.parseData();
    cfg.init();
    writeFiles(modDir, {
        'my_mod.mod': 'mod',
        'config.json': '{ "levels": { "my_level": {} } }',
        'sources.txt': '',
        'levels/my_mod/my_level/world.level': 'level',
        'resource_packages/my_mod/levels.package': 'level = [ "levels/my_mod/my_level/world" ]',
        'resource_packages/my_mod/my_mod.package': 'mod = [ "my_mod" ]',
        'scripts/mods/my_mod/levels.lua': 'levels',
        'scripts/mods/my_mod/my_mod.lua': 'lua'
    });

    // Every file outside the bundle folder, with its contents and time
    const modFiles = () =>
        fs
            .readdirSync(modDir, { recursive: true, withFileTypes: true })
            .filter(entry => entry.isFile() && !entry.parentPath.replace(/\\/g, '/').includes('/bundleV2'))
            .map(entry => {
                const file = `${entry.parentPath}/${entry.name}`;
                return [file, fs.readFileSync(file, 'utf8'), fs.statSync(file).mtimeMs];
            })
            .sort();
    const before = modFiles();

    t.mock.method(childProcess, 'spawn', (exe, args) => fakeCompiler(args));

    await builder.buildMod(`${dir}/sdk`, 'my_mod', { copySource: true });

    assert.ok(exists(modDir, 'bundleV2/0123abcd.mod_bundle'));
    assert.deepEqual(modFiles(), before);
});

test('a mod without sources.txt is built from the staging folder, without its ignored_dirs', async t => {
    cl.init(['build']);
    await config.readData({ mods_dir: dir, template_dir: dir });
    await config.parseData();
    cfg.init();
    writeFiles(modDir, {
        'my_mod.mod': 'mod',
        'config.json': '{ "ignored_dirs": ["art"] }',
        'scripts/mods/my_mod/my_mod.lua': 'lua',
        'art/model.blend': 'not built'
    });

    let compiled;
    t.mock.method(childProcess, 'spawn', (exe, args) => {
        if (args.includes('--source-dir')) {
            compiled = args[args.indexOf('--source-dir') + 1];
        }

        return fakeCompiler(args);
    });

    await builder.buildMod(`${dir}/sdk`, 'my_mod', {});

    assert.equal(compiled, `${dir}/.temp/my_modV2/source`);
    assert.ok(exists(compiled, 'scripts/mods/my_mod/my_mod.lua'));
    assert.ok(!exists(compiled, 'art'));
});

test('an ignored_dirs folder is left out of the build when its case differs from config.json', async t => {
    cl.init(['build']);
    await config.readData({ mods_dir: dir, template_dir: dir });
    await config.parseData();
    cfg.init();
    writeFiles(modDir, {
        'my_mod.mod': 'mod',
        'config.json': '{ "ignored_dirs": ["Art"] }',
        'scripts/mods/my_mod/my_mod.lua': 'lua',
        'art/model.blend': 'not built'
    });

    let compiled;
    t.mock.method(childProcess, 'spawn', (exe, args) => {
        if (args.includes('--source-dir')) {
            compiled = args[args.indexOf('--source-dir') + 1];
        }

        return fakeCompiler(args);
    });

    await builder.buildMod(`${dir}/sdk`, 'my_mod', {});

    assert.ok(exists(compiled, 'scripts/mods/my_mod/my_mod.lua'));
    assert.ok(!exists(compiled, 'art'));
});

test('a build only asks for levels.package when the mod has the levels.lua that generate writes', () => {
    writeFiles(modDir, { 'config.json': '{ "levels": { "my_level": {} } }' });

    // A level listed in config.json by hand, never generated
    builder.checkLevelsPackage('my_mod');

    writeFiles(modDir, { 'scripts/mods/my_mod/levels.lua': 'levels' });
    assert.throws(() => builder.checkLevelsPackage('my_mod'), /Run vmb generate my_mod/);

    writeFiles(modDir, { 'resource_packages/my_mod/levels.package': 'level = []' });
    builder.checkLevelsPackage('my_mod');
});

test('cleanBundleDir removes bundles, .stream and .mod files, and nothing else', async () => {
    writeFiles(dir, {
        'bundleV2/abc.mod_bundle': 'x',
        'bundleV2/abc.stream': 'x',
        'bundleV2/my_mod.mod': 'x',
        'bundleV2/readme.txt': 'x'
    });

    await builder.cleanBundleDir(`${dir}/bundleV2`);

    assert.deepEqual(fs.readdirSync(`${dir}/bundleV2`), ['readme.txt']);
});

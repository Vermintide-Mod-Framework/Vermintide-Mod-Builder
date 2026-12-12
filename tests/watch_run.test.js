// Runs the real vmb watch on a fake mod and Content, and counts how often it runs its actions after a change.
// Each test takes about 15 seconds: watch waits 2 seconds after the last write before it reacts.

import childProcess from 'node:child_process';
import fs from 'node:fs';
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import * as config from '../src/modules/config.js';
import * as levelAdder from '../src/tools/level_adder.js';
import { makeTempDir, writeFiles, removeTempDir, makeContent, makeMod } from './helpers.js';

const MOD = 'test_mod';
const VMB = new URL('../vmb.js', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');

let dir;
beforeEach(() => {
    dir = makeTempDir();
});
afterEach(() => removeTempDir(dir));

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// A mod with a level, and a Content with a game unit the mod can start using, under base
function setUp(base) {
    const content = `${base}/app/content`;
    const modsDir = `${base}/mods`;

    makeContent(content);
    writeFiles(content, { 'scripts/boot.lua': '', 'units/props/crate.unit': 'crate\n' });
    makeMod(`${modsDir}/${MOD}`, MOD);
    writeFiles(`${modsDir}/${MOD}`, { 'sources.txt': '', [`${MOD}.mod`]: 'mod' });

    config.set('modsDir', modsDir, 'contentDir', content);
    levelAdder.addLevel(MOD, 'my_level');

    // The Modding Tools' compiler is a copy of node.exe. It refuses the compiler's arguments and exits, so each build
    // prints "Building" once and fails fast.
    const compilerDir = `${base}/sdk/sdk/engine/win64/dev`;
    fs.mkdirSync(compilerDir, { recursive: true });
    fs.copyFileSync(process.execPath, `${compilerDir}/stingray_win64_dev_x64.exe`);

    writeFiles(base, {
        '.vmbrc': JSON.stringify({
            mods_dir: modsDir,
            use_fallback: true,
            fallback_content_dir: `${base}/app/`,
            fallback_tools_dir: `${base}/sdk/`
        })
    });

    return `${modsDir}/${MOD}`;
}

// The mod starts using a game unit
const useCrate = modDir => () =>
    writeFiles(modDir, { [`scripts/mods/${MOD}/crate.lua`]: 'spawn("units/props/crate")\n' });

// Starts vmb watch, makes one change, and returns how many times it built after that
async function buildsAfter(base, change) {
    const watch = childProcess.spawn(process.execPath, [
        VMB,
        'watch',
        MOD,
        '--actions',
        'sync,build',
        '--no-workshop',
        '--rc',
        base
    ]);
    let output = '';
    watch.stdout.on('data', data => (output += data));
    watch.stderr.on('data', data => (output += data));

    try {
        for (let waited = 0; !output.includes(`Watching ${MOD}`) && waited < 20000; waited += 200) {
            await wait(200);
        }

        assert.ok(output.includes(`Watching ${MOD}`), output);
        const before = output.split(`Building ${MOD}`).length;

        change();
        await wait(12000);

        return output.split(`Building ${MOD}`).length - before;
    } finally {
        watch.kill();
    }
}

test('one change runs the actions once, though sync writes sources.txt in the mod', async () => {
    const modDir = setUp(dir);

    assert.equal(await buildsAfter(dir, useCrate(modDir)), 1);
    assert.match(fs.readFileSync(`${modDir}/sources.txt`, 'utf8'), /units\/props\/crate\.unit/);
});

test('watch sees changes when the mods folder is inside a folder starting with a dot', async () => {
    const base = `${dir}/.vmb`;
    const modDir = setUp(base);

    assert.equal(await buildsAfter(base, useCrate(modDir)), 1);
});

test("watch runs without the Content, and sync still writes the mod's files", async () => {
    const modDir = `${dir}/mods/${MOD}`;
    makeMod(modDir, MOD);
    writeFiles(modDir, { 'config.json': JSON.stringify({ levels: { my_level: {} } }) });
    writeFiles(dir, {
        '.vmbrc': JSON.stringify({
            mods_dir: `${dir}/mods`,
            use_fallback: true,
            fallback_content_dir: `${dir}/no_content/`
        })
    });

    const watch = childProcess.spawn(process.execPath, [
        VMB,
        'watch',
        MOD,
        '--actions',
        'sync',
        '--no-workshop',
        '--rc',
        dir
    ]);
    let output = '';
    watch.stdout.on('data', data => (output += data));
    watch.stderr.on('data', data => (output += data));

    try {
        for (let waited = 0; !output.includes(`Watching ${MOD}`) && waited < 20000; waited += 200) {
            await wait(200);
        }

        assert.ok(output.includes(`Watching ${MOD}`), output);
        assert.match(output, /Install the Modding Tools Content from Steam to edit test_mod's levels/);
        assert.doesNotMatch(output, /Stopped/);
        assert.ok(fs.existsSync(`${modDir}/resource_packages/${MOD}/levels.package`));
        assert.ok(fs.existsSync(`${modDir}/scripts/mods/${MOD}/levels.lua`));
    } finally {
        watch.kill();
    }
});

test('a vmb sync run by hand that changes sources.txt makes watch build', async () => {
    const modDir = setUp(dir);
    useCrate(modDir)();

    // The game unit appears, as after a game update, and sync is run by hand
    const syncByHand = () => {
        writeFiles(`${dir}/app/content`, { 'units/props/crate.unit': 'crate\n' });
        childProcess.execFileSync(process.execPath, [VMB, 'sync', MOD, '--rc', dir]);
    };
    fs.rmSync(`${dir}/app/content/units/props/crate.unit`);

    assert.equal(await buildsAfter(dir, syncByHand), 1);
});

test('watch builds once at start', async () => {
    const modDir = setUp(dir);

    const watch = childProcess.spawn(process.execPath, [VMB, 'watch', MOD, '--no-workshop', '--rc', dir]);
    let output = '';
    watch.stdout.on('data', data => (output += data));
    watch.stderr.on('data', data => (output += data));

    try {
        for (let waited = 0; !output.includes(`Watching ${MOD}`) && waited < 20000; waited += 200) {
            await wait(200);
        }

        assert.equal(output.split(`Building ${MOD}`).length - 1, 1, output);
        assert.ok(fs.existsSync(`${modDir}/resource_packages/${MOD}/levels.package`));
    } finally {
        watch.kill();
    }
});

// Runs the real vmb watch on a fake mod and Content, and counts how often it runs its actions after a change. The tests
// run at the same time, each with its own vmb watch in its own folder.

import childProcess from 'node:child_process';
import fs from 'node:fs';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import * as config from '../src/modules/config.js';
import * as levelAdder from '../src/tools/level_adder.js';
import { makeTempDir, writeFiles, removeTempDir, makeContent, makeMod } from './helpers.js';

const MOD = 'test_mod';
const VMB = new URL('../vmb.js', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');

// Watch reacts to a write once the file hasn't changed for 2 seconds (WRITE_FINISH_TIME in watch.js), and
// glob-watcher waits 200 ms more. The build's own writes come before it ends, so a build that shouldn't happen starts
// within this time after it.
const REACT_TIME = 3000;

// The longest a step may take before the test stops waiting for it
const STEP_TIMEOUT = 30000;

// The fake compiler fails, so a build after a change ends with this line
const BUILD_ENDED = `Stopped ${MOD}'s actions after build failed`;

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

const count = (text, part) => text.split(part).length - 1;

// Waits until condition() is true, or the time is up
async function waitUntil(condition, timeout = STEP_TIMEOUT) {
    for (let waited = 0; !condition() && waited < timeout; waited += 100) {
        await wait(100);
    }
}

// A temporary folder for the test, deleted after it
function tempDir(t) {
    const dir = makeTempDir();
    t.after(() => removeTempDir(dir));
    return dir;
}

// Starts vmb watch with the arguments, and waits until it watches the mod. Returns the process and its output so far.
async function startWatch(args) {
    const watch = childProcess.spawn(process.execPath, [VMB, 'watch', MOD, ...args]);
    const run = { watch, output: '' };
    watch.stdout.on('data', data => (run.output += data));
    watch.stderr.on('data', data => (run.output += data));

    await waitUntil(() => run.output.includes(`Watching ${MOD}`));
    assert.ok(run.output.includes(`Watching ${MOD}`), run.output);
    return run;
}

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

// Starts vmb watch, makes one change, and returns how many times it built after that. It waits for the first build to
// end, then long enough for watch to react to the files that build wrote.
async function buildsAfter(base, change) {
    const run = await startWatch(['--no-workshop', '--rc', base]);

    try {
        const builds = count(run.output, `Building ${MOD}`);
        const ended = count(run.output, BUILD_ENDED);

        change();
        await waitUntil(() => count(run.output, BUILD_ENDED) > ended);
        await wait(REACT_TIME);

        return count(run.output, `Building ${MOD}`) - builds;
    } finally {
        run.watch.kill();
    }
}

describe('vmb watch', { concurrency: true }, () => {
    test('one change runs the actions once, though generate writes sources.txt in the mod', async t => {
        const dir = tempDir(t);
        const modDir = setUp(dir);

        assert.equal(await buildsAfter(dir, useCrate(modDir)), 1);
        assert.match(fs.readFileSync(`${modDir}/sources.txt`, 'utf8'), /units\/props\/crate\.unit/);
    });

    test('watch sees changes when the mods folder is inside a folder starting with a dot', async t => {
        const base = `${tempDir(t)}/.vmb`;
        const modDir = setUp(base);

        assert.equal(await buildsAfter(base, useCrate(modDir)), 1);
    });

    test("watch runs without the Content, and generate still writes the mod's files", async t => {
        const dir = tempDir(t);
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

        const run = await startWatch(['--no-build', '--no-workshop', '--rc', dir]);

        try {
            assert.match(run.output, /Install the Modding Tools Content from Steam to edit test_mod's levels/);
            assert.doesNotMatch(run.output, /Stopped/);
            assert.ok(fs.existsSync(`${modDir}/resource_packages/${MOD}/levels.package`));
            assert.ok(fs.existsSync(`${modDir}/scripts/mods/${MOD}/levels.lua`));
        } finally {
            run.watch.kill();
        }
    });

    test('a vmb generate run by hand that changes sources.txt makes watch build', async t => {
        const dir = tempDir(t);
        const modDir = setUp(dir);
        useCrate(modDir)();

        // The game unit appears, as after a game update, and generate is run by hand
        const generateByHand = () => {
            writeFiles(`${dir}/app/content`, { 'units/props/crate.unit': 'crate\n' });
            childProcess.execFileSync(process.execPath, [VMB, 'generate', MOD, '--rc', dir]);
        };
        fs.rmSync(`${dir}/app/content/units/props/crate.unit`);

        assert.equal(await buildsAfter(dir, generateByHand), 1);
    });

    test('watch builds once at start', async t => {
        const dir = tempDir(t);
        const modDir = setUp(dir);

        const run = await startWatch(['--no-workshop', '--rc', dir]);

        try {
            assert.equal(count(run.output, `Building ${MOD}`), 1, run.output);
            assert.ok(fs.existsSync(`${modDir}/resource_packages/${MOD}/levels.package`));
        } finally {
            run.watch.kill();
        }
    });
});

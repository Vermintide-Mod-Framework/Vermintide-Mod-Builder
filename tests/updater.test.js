import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';

import { zipSync, strToU8 } from 'fflate';

import * as updater from '../src/tools/updater.js';
import { makeTempDir, writeFiles, read, exists, removeTempDir } from './helpers.js';

let dir;
beforeEach(() => {
    dir = makeTempDir();
    // The daily check keeps its file in the test folder
    mock.method(os, 'homedir', () => dir);
});
afterEach(() => {
    mock.restoreAll();
    mock.timers.reset();
    removeTempDir(dir);
});

// Catches what vmb prints from here on. The returned function gives the lines printed since its last call.
function catchPrinted() {
    const consoleLog = mock.method(console, 'log', () => {});

    return () => {
        const lines = consoleLog.mock.calls.map(call => call.arguments[0]);
        consoleLog.mock.resetCalls();
        return lines;
    };
}

// Makes the given day today
function setToday(day) {
    mock.timers.reset();
    mock.timers.enable({ apis: ['Date'], now: new Date(`${day}T12:00`) });
}

const version = text => updater.parseVersion(text);
const compare = (a, b) => Math.sign(updater.compareVersions(version(a), version(b)));

function release(tag, { prerelease = tag.includes('-'), zip = null, digest = null } = {}) {
    const name = `vmb-${tag}.zip`;
    return {
        tag_name: tag,
        html_url: `https://example.com/releases/tag/${tag}`,
        prerelease,
        draft: false,
        assets: zip ? [{ name, browser_download_url: `https://example.com/${name}`, digest }] : []
    };
}

function releaseZip(files) {
    return Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)]))));
}

function sha256(data) {
    return 'sha256:' + crypto.createHash('sha256').update(data).digest('hex');
}

// Makes fetch answer the releases list and the zip download like GitHub
function fakeGitHub(releases, zipData) {
    mock.method(globalThis, 'fetch', url =>
        Promise.resolve({
            ok: true,
            status: 200,
            json: () => Promise.resolve(releases),
            arrayBuffer: () => Promise.resolve(url.endsWith('.zip') ? zipData : null)
        })
    );
}

test('alpha10 comes after alpha6, and a release after its pre-releases', () => {
    assert.equal(compare('2.0.0-alpha10', '2.0.0-alpha6'), 1);
    assert.equal(compare('2.0.0-alpha.10', '2.0.0-alpha6'), 1);
    assert.equal(compare('2.0.0-alpha.6', '2.0.0-alpha6'), 0);
    assert.equal(compare('2.0.0', '2.0.0-alpha6'), 1);
    assert.equal(compare('2.0.0-beta1', '2.0.0-alpha9'), 1);
    assert.equal(compare('1.9.1', '2.0.0-alpha1'), -1);
    assert.equal(compare('2.0.1', '2.0.0'), 1);
    assert.equal(updater.parseVersion('latest'), null);
});

test('the newest higher release is picked, pre-releases only when asked, and never an older one', () => {
    const releases = [release('2.0.0-alpha7'), release('2.0.0-alpha10'), release('1.9.1'), release('2.0.0-alpha6')];

    assert.equal(updater.newestRelease(releases, '2.0.0-alpha6', true).tag_name, '2.0.0-alpha10');
    assert.equal(updater.newestRelease(releases, '2.0.0-alpha6', false), null);
    assert.equal(updater.newestRelease(releases, '2.0.0-alpha10', true), null);
    assert.equal(updater.newestRelease([{ ...release('2.0.0'), draft: true }], '1.9.1', true), null);
    assert.equal(updater.newestRelease([release('2.0.0'), ...releases], '1.9.1', false).tag_name, '2.0.0');
});

test('a release needs its zip and a SHA-256, and a download has to match it', async () => {
    assert.throws(() => updater.releaseZip(release('2.0.0-alpha7')), /has no vmb-2\.0\.0-alpha7\.zip/);
    assert.throws(() => updater.releaseZip(release('2.0.0-alpha7', { zip: true })), /lists no SHA-256/);

    const zipData = releaseZip({ 'vmb.exe': 'new' });
    const zip = updater.releaseZip(release('2.0.0-alpha7', { zip: true, digest: sha256(Buffer.from('other')) }));

    fakeGitHub([], zipData);
    await assert.rejects(updater.download(zip), /doesn't match its SHA-256/);
});

test('the zip is extracted with its folders, and needs vmb.exe', () => {
    fs.mkdirSync(`${dir}/a`);
    updater.extract(releaseZip({ 'vmb.exe': 'exe', '.template/core/x.lua': 'x', 'mods/': '' }), `${dir}/a`);

    assert.equal(read(dir, 'a/vmb.exe'), 'exe');
    assert.equal(read(dir, 'a/.template/core/x.lua'), 'x');
    assert.ok(exists(dir, 'a/mods'));

    fs.mkdirSync(`${dir}/b`);
    assert.throws(() => updater.extract(releaseZip({ LICENSE: 'l' }), `${dir}/b`), /no vmb\.exe/);
    assert.throws(() => updater.extract(Buffer.from('not a zip'), `${dir}/b`), /can't be read/);
});

test('replace swaps whole folders, keeps mods, and deletes what it set aside', () => {
    writeFiles(dir, {
        'vmb/vmb.exe': 'old exe',
        'vmb/.template/dropped.txt': 'old',
        'vmb/LICENSE': 'old',
        'vmb/mods/my_mod/my_mod.mod': 'mine',
        'staging/vmb.exe': 'new exe',
        'staging/.template/kept.txt': 'new',
        'staging/LICENSE': 'new',
        'staging/resources/mask.png': 'png'
    });

    updater.replace(`${dir}/vmb`, `${dir}/staging`);

    assert.equal(read(dir, 'vmb/vmb.exe'), 'new exe');
    assert.equal(read(dir, 'vmb/.template/kept.txt'), 'new');
    assert.ok(!exists(dir, 'vmb/.template/dropped.txt'));
    assert.equal(read(dir, 'vmb/resources/mask.png'), 'png');
    assert.equal(read(dir, 'vmb/mods/my_mod/my_mod.mod'), 'mine');
    assert.deepEqual(fs.readdirSync(`${dir}/vmb`).sort(), ['.template', 'LICENSE', 'mods', 'resources', 'vmb.exe']);
});

test('a failed replace puts everything back as it was', t => {
    writeFiles(dir, {
        'vmb/vmb.exe': 'old exe',
        'vmb/.template/a.txt': 'old',
        'vmb/LICENSE': 'old',
        'staging/vmb.exe': 'new exe',
        'staging/.template/a.txt': 'new',
        'staging/LICENSE': 'new'
    });

    // Moving LICENSE in fails
    const rename = fs.renameSync;
    t.mock.method(fs, 'renameSync', (from, to) => {
        if (from.endsWith('staging/LICENSE')) {
            throw new Error('busy');
        }
        return rename(from, to);
    });

    assert.throws(() => updater.replace(`${dir}/vmb`, `${dir}/staging`), /busy/);
    t.mock.restoreAll();

    assert.equal(read(dir, 'vmb/vmb.exe'), 'old exe');
    assert.equal(read(dir, 'vmb/.template/a.txt'), 'old');
    assert.equal(read(dir, 'vmb/LICENSE'), 'old');
    assert.deepEqual(fs.readdirSync(`${dir}/vmb`).sort(), ['.template', 'LICENSE', 'vmb.exe']);
});

test('an exe set aside that is still in use gets the next free name, and a later start deletes it', t => {
    writeFiles(dir, { 'vmb/vmb.exe': 'old', 'vmb/vmb.exe.old': 'running', 'staging/vmb.exe': 'new' });

    // An old vmb watch still runs vmb.exe.old, and the running exe can't be deleted
    const rm = fs.rmSync;
    t.mock.method(fs, 'rmSync', (file, options) => {
        if (/vmb\.exe\.old\d*$/.test(file)) {
            throw new Error('in use');
        }
        return rm(file, options);
    });

    updater.replace(`${dir}/vmb`, `${dir}/staging`);
    t.mock.restoreAll();

    assert.equal(read(dir, 'vmb/vmb.exe'), 'new');
    assert.equal(read(dir, 'vmb/vmb.exe.old'), 'running');
    assert.equal(read(dir, 'vmb/vmb.exe.old2'), 'old');

    writeFiles(dir, { 'vmb/.template.old/x': 'x', 'vmb/my.old': 'not vmb' });
    updater.removeAsideFiles(`${dir}/vmb`);

    assert.deepEqual(fs.readdirSync(`${dir}/vmb`).sort(), ['my.old', 'vmb.exe']);
});

test('update installs the newest release, and says when vmb is up to date', async () => {
    writeFiles(dir, { 'vmb/vmb.exe': 'old exe', 'vmb/LICENSE': 'old' });
    const zipData = releaseZip({ 'vmb.exe': 'new exe', LICENSE: 'new', 'mods/': '' });
    const releases = [release('2.0.0-alpha7', { zip: true, digest: sha256(zipData) }), release('2.0.0-alpha6')];
    fakeGitHub(releases, zipData);
    const printed = catchPrinted();

    const updated = await updater.update(`${dir}/vmb`, '2.0.0-alpha6', true);

    assert.equal(updated, '2.0.0-alpha7');
    assert.equal(read(dir, 'vmb/vmb.exe'), 'new exe');
    assert.deepEqual(fs.readdirSync(`${dir}/vmb`).sort(), ['LICENSE', 'vmb.exe']);
    assert.deepEqual(printed(), [
        'Downloading vmb 2.0.0-alpha7',
        'Updated vmb from 2.0.0-alpha6 to 2.0.0-alpha7',
        'Changelog: https://example.com/releases/tag/2.0.0-alpha7'
    ]);

    await updater.update(`${dir}/vmb`, '2.0.0-alpha6', false);
    assert.deepEqual(printed(), [
        'vmb 2.0.0-alpha6 is up to date',
        'A newer pre-release is out, 2.0.0-alpha7. To get it, run vmb self-update --pre.'
    ]);
});

test('a failed update says where to download vmb by hand', async () => {
    writeFiles(dir, { 'vmb/vmb.exe': 'old exe' });
    const zipData = releaseZip({ 'vmb.exe': 'new exe' });
    fakeGitHub([release('2.0.0-alpha7', { zip: true, digest: sha256(Buffer.from('other')) })], zipData);
    catchPrinted();

    await assert.rejects(
        updater.update(`${dir}/vmb`, '2.0.0-alpha6', true),
        /doesn't match its SHA-256.*\nDownload vmb by hand from https:\/\/example\.com\/releases\/tag\/2\.0\.0-alpha7$/s
    );
    assert.equal(read(dir, 'vmb/vmb.exe'), 'old exe');

    mock.method(globalThis, 'fetch', () => Promise.resolve({ ok: false, status: 503 }));
    await assert.rejects(
        updater.update(`${dir}/vmb`, '2.0.0-alpha6', true),
        /\nDownload vmb by hand from https:\/\/github\.com\/Vermintide-Mod-Framework\/Vermintide-Mod-Builder\/releases$/
    );
});

const checkFile = () => JSON.parse(read(dir, '.vmb-update-check'));

test('the check asks GitHub once a day and saves the newest release and pre-release', async () => {
    setToday('2026-12-06');
    fakeGitHub([release('2.0.0'), release('2.0.1-alpha1'), release('1.9.1')]);

    await updater.startCheck();
    assert.deepEqual(checkFile(), { checked: '2026-12-06', release: '2.0.0', preRelease: '2.0.1-alpha1' });

    assert.equal(updater.startCheck(), null);
    assert.equal(globalThis.fetch.mock.callCount(), 1);
});

test("a check that fails doesn't count, and keeps what an earlier check found", async () => {
    const earlier = { checked: '2026-12-05', release: '2.0.0', preRelease: '2.0.0' };
    writeFiles(dir, { '.vmb-update-check': JSON.stringify(earlier) });
    setToday('2026-12-06');
    mock.method(globalThis, 'fetch', () => Promise.resolve({ ok: false, status: 500 }));

    await updater.startCheck();
    assert.deepEqual(checkFile(), earlier);
    assert.notEqual(updater.startCheck(), null);
});

test('every command prints the notice from what the check saved', () => {
    writeFiles(dir, {
        '.vmb-update-check': JSON.stringify({ checked: '2026-12-06', release: '2.0.0', preRelease: '2.0.1-alpha1' })
    });
    const printed = catchPrinted();

    updater.finishCheck(null, '1.9.1');
    updater.finishCheck(null, '2.0.0-alpha6');
    updater.finishCheck(null, '2.0.0');
    updater.finishCheck(null, '2.0.1-alpha1');

    // A full release only hears about full releases
    assert.deepEqual(printed(), [
        '\nvmb 2.0.0 is out. To get it, run vmb self-update.',
        '\nvmb 2.0.1-alpha1 is out. To get it, run vmb self-update --pre.'
    ]);
});

test('a command that ends before GitHub answers prints the notice when the answer comes', async () => {
    setToday('2026-12-06');
    let answer;
    mock.method(globalThis, 'fetch', () => new Promise(resolve => (answer = resolve)));
    const check = updater.startCheck();
    const printed = catchPrinted();

    updater.finishCheck(check, '2.0.0-alpha6');
    assert.deepEqual(printed(), []);

    answer({ ok: true, json: () => Promise.resolve([release('2.0.0-alpha7')]) });
    await check;
    await Promise.resolve();

    assert.deepEqual(printed(), ['\nvmb 2.0.0-alpha7 is out. To get it, run vmb self-update --pre.']);
    assert.equal(checkFile().checked, '2026-12-06');
});

import fs from 'node:fs';
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import * as config from '../src/modules/config.js';
import * as levelAdder from '../src/tools/level_adder.js';
import * as links from '../src/tools/links.js';
import * as modConfig from '../src/tools/mod_config.js';
import { makeTempDir, writeFiles, exists, removeTempDir, makeContent, makeMod } from './helpers.js';

const MOD = 'test_mod';
const LEVEL = 'my_level';

let dir, content, modDir;

beforeEach(() => {
    dir = makeTempDir();
    content = dir + '/content';
    modDir = dir + '/mods/' + MOD;
    makeContent(content);
    makeMod(modDir, MOD);
    config.set('modsDir', dir + '/mods', 'contentDir', content);
});

afterEach(() => removeTempDir(dir));

// existsSync follows a link, so a link to a folder that's gone looks missing
const isLinkThere = link => fs.lstatSync(link, { throwIfNoEntry: false }) !== undefined;

function addLevel() {
    return levelAdder.addLevel(MOD, LEVEL);
}

function linkTarget(relative) {
    return fs
        .readlinkSync(content + '/' + relative)
        .replace(/\\/g, '/')
        .replace(/\/$/, '')
        .toLowerCase();
}

test('relink makes the links again, so Toolcenter notices changes', () => {
    addLevel();
    const linkId = () => fs.lstatSync(`${content}/levels/${MOD}`, { bigint: true }).ino;
    const before = linkId();

    assert.deepEqual(links.relink(MOD), { hasLinks: true, done: [`Linked ${MOD}`] });
    assert.notEqual(linkId(), before);
    assert.equal(linkTarget(`levels/${MOD}`), `${modDir}/levels/${MOD}`.toLowerCase());
});

test('relink deletes the links of a mod without levels', () => {
    writeFiles(modDir, { [`wwise/${MOD}/beeps.bnk`]: '' });
    fs.mkdirSync(`${content}/wwise`);
    addLevel();
    assert.ok(exists(content, `wwise/${MOD}`));

    modConfig.write(MOD, { levels: {} });
    assert.deepEqual(links.relink(MOD), {
        hasLinks: false,
        done: [`Deleted the link "${content}/levels/${MOD}"`, `Deleted the link "${content}/wwise/${MOD}"`]
    });
    assert.ok(!fs.existsSync(`${content}/levels/${MOD}`));
    assert.ok(!fs.existsSync(`${content}/wwise/${MOD}`));
    assert.ok(exists(modDir, `levels/${MOD}/${LEVEL}/world.level`));

    assert.deepEqual(links.relink(MOD), { hasLinks: false, done: [] });
});

test('relink keeps the sound bank link of a mod with banks and no levels', () => {
    writeFiles(modDir, { [`wwise/${MOD}/beeps.bnk`]: '' });
    fs.mkdirSync(`${content}/wwise`);
    addLevel();

    modConfig.write(MOD, { levels: {}, soundbanks: { beeps: { file: 'beeps.bnk' } } });
    links.relink(MOD);

    assert.ok(!fs.existsSync(`${content}/levels/${MOD}`));
    assert.equal(linkTarget(`wwise/${MOD}`), `${modDir}/wwise/${MOD}`.toLowerCase());
});

test("relink makes no link to a levels folder that isn't there, and deletes the old one", () => {
    addLevel();
    fs.rmSync(`${modDir}/levels`, { recursive: true });

    assert.deepEqual(links.relink(MOD), {
        hasLinks: true,
        done: [
            `Deleted the link "${content}/levels/${MOD}"`,
            `Left out the link to "${modDir}/levels/${MOD}": the folder isn't there`
        ]
    });
    assert.throws(() => fs.lstatSync(`${content}/levels/${MOD}`), { code: 'ENOENT' });
});

test('relink links the Content to the mod again after the mod moves', () => {
    addLevel();
    const movedDir = dir + '/moved/' + MOD;
    fs.mkdirSync(dir + '/moved');
    fs.renameSync(modDir, movedDir);
    config.set('modsDir', dir + '/moved');

    links.relink(MOD);

    assert.equal(linkTarget(`levels/${MOD}`), `${movedDir}/levels/${MOD}`.toLowerCase());
});

test("relink won't replace a link to another folder that exists", () => {
    addLevel();
    const otherDir = dir + '/other/' + MOD;
    fs.mkdirSync(`${otherDir}/levels/${MOD}`, { recursive: true });
    config.set('modsDir', dir + '/other');
    modConfig.write(MOD, { levels: { [LEVEL]: {} } });

    assert.throws(() => links.relink(MOD), /already exists and links to/);
});

test("removeBrokenLinks deletes vmb's links to mods that are gone from the mods folder", () => {
    addLevel();
    fs.mkdirSync(`${dir}/mods/gone/levels/gone`, { recursive: true });
    fs.symlinkSync(`${dir}/mods/gone/levels/gone`, `${content}/levels/gone`, 'junction');
    fs.rmSync(`${dir}/mods/gone`, { recursive: true });

    const done = [];
    links.removeBrokenLinks(done);

    assert.deepEqual(done, [
        `Deleted the link "${content}/levels/gone" to "${dir}/mods/gone/levels/gone", which is gone`
    ]);
    assert.ok(!isLinkThere(`${content}/levels/gone`));
    assert.equal(linkTarget(`levels/${MOD}`), `${modDir}/levels/${MOD}`.toLowerCase());
});

test('removeBrokenLinks leaves links to anywhere else alone, even when their folder is gone', () => {
    // A link from another tool, and a link to a mod in another mods folder
    fs.mkdirSync(`${dir}/elsewhere/stuff`, { recursive: true });
    fs.mkdirSync(`${dir}/other_mods/other/levels/other`, { recursive: true });
    fs.symlinkSync(`${dir}/elsewhere/stuff`, `${content}/levels/stuff`, 'junction');
    fs.symlinkSync(`${dir}/other_mods/other/levels/other`, `${content}/levels/other`, 'junction');
    fs.rmSync(`${dir}/elsewhere`, { recursive: true });
    fs.rmSync(`${dir}/other_mods`, { recursive: true });

    const done = [];
    links.removeBrokenLinks(done);

    assert.deepEqual(done, []);
    assert.ok(isLinkThere(`${content}/levels/stuff`));
    assert.ok(isLinkThere(`${content}/levels/other`));
});

test("addLink makes the mod's folder, lists it in config.json and links it at the same path", () => {
    assert.deepEqual(links.addLink(MOD, 'units/beings/my_rat'), [
        `Made the folder "${modDir}/units/beings/my_rat"`,
        `Listed "units/beings/my_rat" in the links in "${modDir}/config.json"`,
        `Linked "${content}/units/beings/my_rat" to "${modDir}/units/beings/my_rat"`
    ]);
    assert.deepEqual(modConfig.links(MOD), ['units/beings/my_rat']);
    assert.equal(linkTarget('units/beings/my_rat'), `${modDir}/units/beings/my_rat`.toLowerCase());

    // Adding it again only makes the link again
    assert.deepEqual(links.addLink(MOD, 'units\\beings\\my_rat\\'), []);
    assert.deepEqual(modConfig.links(MOD), ['units/beings/my_rat']);
});

test('addLink refuses a path outside the mod', () => {
    for (const folder of ['', '../other', 'units/../../other', 'C:/units', '/units', 'units//my_rat']) {
        assert.throws(() => links.addLink(MOD, folder), /must be a folder's path in the mod/);
    }

    assert.ok(!fs.existsSync(`${modDir}/config.json`));
});

test("addLink won't replace a folder of the Content's own", () => {
    fs.mkdirSync(`${content}/units/beings/skaven`, { recursive: true });

    assert.throws(() => links.addLink(MOD, 'units/beings/skaven'), /already exists and is a folder, not a link/);
});

test('relink links the paths in links, for a mod without levels too', () => {
    fs.mkdirSync(`${modDir}/units/my_rat`, { recursive: true });
    modConfig.write(MOD, { links: ['units/my_rat'] });

    assert.deepEqual(links.relink(MOD), {
        hasLinks: true,
        done: [`Linked "${content}/units/my_rat" to "${modDir}/units/my_rat"`, `Linked ${MOD}`]
    });
    assert.equal(linkTarget('units/my_rat'), `${modDir}/units/my_rat`.toLowerCase());
});

test("relink makes no link to a linked folder that isn't there", () => {
    modConfig.write(MOD, { links: ['units/my_rat'] });

    assert.deepEqual(links.relink(MOD), {
        hasLinks: true,
        done: [`Left out the link to "${modDir}/units/my_rat": the folder isn't there`]
    });
    assert.ok(!isLinkThere(`${content}/units/my_rat`));
});

test("removeLink deletes the link and takes the path out of links, and keeps the mod's folder", () => {
    links.addLink(MOD, 'units/my_rat');

    assert.deepEqual(links.removeLink(MOD, 'units/my_rat'), [
        `Deleted the link "${content}/units/my_rat"`,
        `Removed "units/my_rat" from the links in "${modDir}/config.json"`
    ]);
    assert.deepEqual(modConfig.links(MOD), []);
    assert.ok(!isLinkThere(`${content}/units/my_rat`));
    assert.ok(exists(modDir, 'units/my_rat'));

    assert.throws(() => links.removeLink(MOD, 'units/my_rat'), /test_mod has no link "units\/my_rat" in its config/);
});

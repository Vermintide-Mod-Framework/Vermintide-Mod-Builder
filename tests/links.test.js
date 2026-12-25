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
    fs.mkdirSync(`${content}/units`);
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

test('relink deletes the levels link of a mod without levels', () => {
    addLevel();

    modConfig.write(MOD, { levels: {} });
    assert.deepEqual(links.relink(MOD), { hasLinks: false, done: [`Deleted the link "${content}/levels/${MOD}"`] });
    assert.ok(!fs.existsSync(`${content}/levels/${MOD}`));
    assert.ok(exists(modDir, `levels/${MOD}/${LEVEL}/world.level`));

    assert.deepEqual(links.relink(MOD), { hasLinks: false, done: [] });
});

test('relink links the sound banks of a mod that lists them in config.json', () => {
    writeFiles(modDir, { [`wwise/${MOD}/beeps.bnk`]: '' });
    fs.mkdirSync(`${content}/wwise`);

    // Without banks in config.json, the folder isn't linked
    assert.deepEqual(links.relink(MOD), { hasLinks: false, done: [] });

    modConfig.write(MOD, { soundbanks: { beeps: { file: 'beeps.bnk' } } });

    assert.deepEqual(links.relink(MOD), {
        hasLinks: true,
        done: [`Linked "${content}/wwise/${MOD}" to "${modDir}/wwise/${MOD}"`, `Linked ${MOD}`]
    });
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

test("addLink makes the mod's folder, lists it in config.json and links it", () => {
    assert.deepEqual(links.addLink(MOD, 'units'), [
        `Made the folder "${modDir}/units/${MOD}"`,
        `Listed "units" in the links in "${modDir}/config.json"`,
        `Linked "${content}/units/${MOD}" to "${modDir}/units/${MOD}"`
    ]);
    assert.deepEqual(modConfig.links(MOD), ['units']);
    assert.equal(linkTarget(`units/${MOD}`), `${modDir}/units/${MOD}`.toLowerCase());

    // Adding it again only makes the link again
    assert.deepEqual(links.addLink(MOD, 'units'), []);
    assert.deepEqual(modConfig.links(MOD), ['units']);
});

test("addLink refuses the folders vmb links itself and the ones the Content doesn't have", () => {
    assert.throws(() => links.addLink(MOD, 'levels'), /vmb links levels\/<mod_name> itself/);
    assert.throws(() => links.addLink(MOD, 'wwise'), /vmb links wwise\/<mod_name> itself/);
    assert.throws(() => links.addLink(MOD, 'textures'), /"textures" isn't a folder at the top of the Modding Tools/);
    assert.throws(() => links.addLink(MOD, 'units/beings'), /"units\/beings" isn't a folder at the top/);

    assert.ok(!fs.existsSync(`${modDir}/config.json`));
    assert.ok(!fs.existsSync(`${modDir}/units`));
});

test('relink links the folders in links, for a mod without levels too', () => {
    fs.mkdirSync(`${modDir}/units/${MOD}`, { recursive: true });
    modConfig.write(MOD, { links: { units: {} } });

    assert.deepEqual(links.relink(MOD), {
        hasLinks: true,
        done: [`Linked "${content}/units/${MOD}" to "${modDir}/units/${MOD}"`, `Linked ${MOD}`]
    });
    assert.equal(linkTarget(`units/${MOD}`), `${modDir}/units/${MOD}`.toLowerCase());
});

test('relink, addLink and removeLink work with the list of links vmb 2.0.0 wrote', () => {
    fs.mkdirSync(`${content}/materials`, { recursive: true });
    fs.mkdirSync(`${modDir}/units/${MOD}`, { recursive: true });
    modConfig.write(MOD, { links: ['units'] });

    assert.equal(links.relink(MOD).hasLinks, true);
    assert.ok(isLinkThere(`${content}/units/${MOD}`));

    links.addLink(MOD, 'materials');
    assert.deepEqual(modConfig.links(MOD), ['units', 'materials']);
    assert.ok(isLinkThere(`${content}/units/${MOD}`));

    modConfig.write(MOD, { links: ['units', 'materials'] });
    links.removeLink(MOD, 'units');
    assert.deepEqual(modConfig.links(MOD), ['materials']);
    assert.ok(!isLinkThere(`${content}/units/${MOD}`));
    assert.ok(isLinkThere(`${content}/materials/${MOD}`));
});

test('relink deletes the link of a folder taken out of links', () => {
    links.addLink(MOD, 'units');
    modConfig.write(MOD, {});

    assert.deepEqual(links.relink(MOD), { hasLinks: false, done: [`Deleted the link "${content}/units/${MOD}"`] });
    assert.ok(!isLinkThere(`${content}/units/${MOD}`));
    assert.ok(exists(modDir, `units/${MOD}`));
});

test("relink fails on a folder in links that the Content doesn't have", () => {
    modConfig.write(MOD, { links: { textures: {} } });

    assert.throws(() => links.relink(MOD), /"textures" isn't a folder at the top of the Modding Tools Content/);
});

test("removeBrokenLinks deletes vmb's links of any folder to mods that are gone", () => {
    fs.mkdirSync(`${dir}/mods/gone/units/gone`, { recursive: true });
    fs.symlinkSync(`${dir}/mods/gone/units/gone`, `${content}/units/gone`, 'junction');
    fs.rmSync(`${dir}/mods/gone`, { recursive: true });

    const done = [];
    links.removeBrokenLinks(done);

    assert.deepEqual(done, [
        `Deleted the link "${content}/units/gone" to "${dir}/mods/gone/units/gone", which is gone`
    ]);
    assert.ok(!isLinkThere(`${content}/units/gone`));
});

test("removeLink deletes the link and takes the folder out of links, and keeps the mod's folder", () => {
    links.addLink(MOD, 'units');

    assert.deepEqual(links.removeLink(MOD, 'units'), [
        `Removed "units" from the links in "${modDir}/config.json"`,
        `Deleted the link "${content}/units/${MOD}"`,
        `Kept the folder "${modDir}/units/${MOD}". Delete it if you don't need it.`
    ]);
    assert.deepEqual(modConfig.links(MOD), []);
    assert.ok(!isLinkThere(`${content}/units/${MOD}`));
    assert.ok(exists(modDir, `units/${MOD}`));

    assert.throws(() => links.removeLink(MOD, 'units'), /test_mod has no link "units" in its config\.json/);
});

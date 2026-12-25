// vmb link

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import * as cl from '../src/modules/cl.js';
import * as config from '../src/modules/config.js';
import taskLink from '../src/tasks/link.js';
import * as levelAdder from '../src/tools/level_adder.js';
import { makeTempDir, removeTempDir, makeContent, makeMod, writeFiles } from './helpers.js';

const MOD = 'test_mod';
const OTHER = 'other_mod';

let dir, content;
beforeEach(() => {
    dir = makeTempDir();
    content = `${dir}/app/content`;
    makeContent(content);
    writeFiles(content, { 'scripts/boot.lua': '' });
    makeMod(`${dir}/mods/${MOD}`, MOD);
    makeMod(`${dir}/mods/${OTHER}`, OTHER);

    config.set('modsDir', `${dir}/mods`, 'contentDir', content);
    levelAdder.addLevel(MOD, 'my_level');
});
afterEach(() => removeTempDir(dir));

// existsSync follows a link, so a link to a folder that's gone looks missing
const isLinkThere = link => fs.lstatSync(link, { throwIfNoEntry: false }) !== undefined;

async function runLink(args = [], contentDir = `${dir}/app/`) {
    cl.init(['link', ...args]);
    cl.setPlainArgs(args);
    await config.readData({
        mods_dir: `${dir}/mods`,
        template_dir: `${dir}/template`,
        use_fallback: true,
        fallback_content_dir: contentDir
    });
    await config.parseData();
    config.set('contentDir', undefined);

    return taskLink();
}

const linkId = modName => fs.lstatSync(`${content}/levels/${modName}`, { bigint: true }).ino;

test('vmb link makes the links of every mod with levels again', async () => {
    const before = linkId(MOD);

    assert.equal(await runLink(), 0);
    assert.notEqual(linkId(MOD), before);
    assert.ok(!fs.existsSync(`${content}/levels/${OTHER}`));
});

test('vmb link links only the named mods, and a named mod without levels is fine', async () => {
    const before = linkId(MOD);

    assert.equal(await runLink([OTHER]), 0);
    assert.equal(linkId(MOD), before);
});

test('vmb link links a mod that has links and no levels', async () => {
    fs.mkdirSync(`${content}/units`);
    fs.mkdirSync(`${dir}/mods/${OTHER}/units/${OTHER}`, { recursive: true });
    fs.writeFileSync(`${dir}/mods/${OTHER}/config.json`, JSON.stringify({ links: { units: {} } }));

    assert.equal(await runLink(), 0);
    assert.ok(fs.lstatSync(`${content}/units/${OTHER}`).isSymbolicLink());
});

test('vmb link does nothing when one of the names has no mod folder', async () => {
    const before = linkId(MOD);

    assert.equal(await runLink([MOD, 'not_a_mod']), 1);
    assert.equal(linkId(MOD), before);
});

test('vmb link deletes the link of a mod whose folder was deleted', async () => {
    fs.rmSync(`${dir}/mods/${MOD}`, { recursive: true });

    assert.equal(await runLink(), 0);
    assert.ok(!isLinkThere(`${content}/levels/${MOD}`));
});

test('vmb link removes the levels of a mod whose folder was deleted from the Content', async () => {
    fs.rmSync(`${dir}/mods/${MOD}`, { recursive: true });

    assert.equal(await runLink(), 0);
    assert.ok(!fs.readFileSync(`${content}/scripts/settings/dlcs/vmb/vmb_levels.lua`, 'utf8').includes('my_level'));
    assert.ok(!fs.existsSync(`${content}/resource_packages/levels/${MOD}`));
    assert.ok(!fs.existsSync(`${content}/scripts/settings/terror_events/terror_events_my_level.lua`));
});

test('vmb link fails without the Content', async () => {
    assert.equal(await runLink([MOD], `${dir}/no_content/`), 1);
});

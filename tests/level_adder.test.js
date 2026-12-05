import fs from 'node:fs';
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import * as config from '../src/modules/config.js';
import * as levelAdder from '../src/tools/level_adder.js';
import * as modConfig from '../src/tools/mod_config.js';
import { makeTempDir, writeFiles, read, exists, removeTempDir, makeContent, makeMod } from './helpers.js';

const MOD = 'test_mod';
const LEVEL = 'my_level';
const LEVEL_DIR = `levels/${MOD}/${LEVEL}`;
const LEVEL_SETTINGS = 'scripts/settings/dlcs/mod_tools/level_settings_mod_tools.lua';
const MOD_TOOLS_PACKAGE = 'resource_packages/dlcs/mod_tools.package';
const VMB_LEVELS = 'scripts/settings/dlcs/vmb/vmb_levels.lua';
const VMB_PACKAGE = 'resource_packages/dlcs/vmb.package';
const VMB_LEVEL_SETTINGS = 'scripts/settings/dlcs/vmb/vmb_level_settings.lua';
const VMB_STATISTICS = 'scripts/settings/dlcs/vmb/vmb_statistics.lua';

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

function addLevel(levelName = LEVEL) {
    return levelAdder.addLevel(MOD, levelName);
}

function linkTarget(relative) {
    return fs
        .readlinkSync(content + '/' + relative)
        .replace(/\\/g, '/')
        .replace(/\/$/, '')
        .toLowerCase();
}

test("add level makes the level's files and lists it in config.json", () => {
    addLevel();

    for (const file of ['world.level', 'level.lua', 'level_settings.lua', 'missions.lua', 'terror_events.lua']) {
        assert.ok(exists(modDir, `${LEVEL_DIR}/${file}`), file);
    }
    assert.match(read(modDir, `${LEVEL_DIR}/world.level`), /^editor_metadata = \{/);
    assert.match(read(modDir, `${LEVEL_DIR}/level.lua`), /level_name = "levels\/test_mod\/my_level\/world"/);
    assert.deepEqual(modConfig.read(MOD).levels, { [LEVEL]: {} });
});

test("add level writes levels.lua and adds the level to the mod's script, package and localization", () => {
    addLevel();

    const levels = read(modDir, `scripts/mods/${MOD}/levels.lua`);
    assert.match(levels, /`Test Mod` mod must be lower than Custom Missions Support/);
    assert.match(levels, /my_level = mod\.levels:add\("my_level", mod:dofile\("levels\/test_mod\/my_level\/level"\)\)/);

    assert.match(
        read(modDir, `scripts/mods/${MOD}/${MOD}.lua`),
        /\n\n-- Adds the mod's levels\nlocal levels = mod:dofile\("scripts\/mods\/test_mod\/levels"\)\n$/
    );

    const modPackage = read(modDir, `resource_packages/${MOD}/${MOD}.package`);
    assert.match(modPackage, /level = \[\n\t"levels\/test_mod\/my_level\/world"\n\]/);
    assert.match(modPackage, /"levels\/test_mod\/my_level\/\*"/);

    const localization = read(modDir, `scripts/mods/${MOD}/${MOD}_localization.lua`);
    assert.match(localization, /\tlevel_my_level = \{\n\t\ten = "My Level",\n\t\},/);
    assert.match(localization, /\tlevel_my_level_description = \{\n\t\ten = "",\n\t\},\n\}\n$/);
});

test("add level sets the Content up in vmb's own files, and only adds DLCSettings.vmb to the game's", () => {
    const stock = [read(content, MOD_TOOLS_PACKAGE), read(content, LEVEL_SETTINGS)];
    addLevel();

    assert.equal(linkTarget(`levels/${MOD}`), `${modDir}/levels/${MOD}`.toLowerCase());
    assert.match(
        read(content, `resource_packages/levels/${MOD}/${LEVEL}.package`),
        /lua = \[\n\t"levels\/test_mod\/my_level\/\*"\n\]/
    );
    assert.match(
        read(content, `scripts/settings/terror_events/terror_events_${LEVEL}.lua`),
        /local_require\("levels\/test_mod\/my_level\/missions"\)/
    );

    assert.match(read(content, VMB_LEVELS), /\n\t\{ name = "my_level", mod = "test_mod" \},\n/);

    const vmbPackage = read(content, VMB_PACKAGE);
    assert.match(vmbPackage, /"scripts\/settings\/dlcs\/vmb\/\*"/);
    assert.match(vmbPackage, /"scripts\/settings\/terror_events\/terror_events_my_level"/);
    assert.match(vmbPackage, /"levels\/test_mod\/my_level\/level_settings"/);
    assert.match(vmbPackage, /package = \[\n\t"resource_packages\/levels\/test_mod\/my_level"\n\]/);

    assert.match(read(content, VMB_LEVEL_SETTINGS), /require\("scripts\/settings\/dlcs\/vmb\/vmb_levels"\)/);
    assert.match(read(content, VMB_STATISTICS), /add_level_statistics\(level\.name\)/);
    assert.match(
        read(content, 'scripts/settings/dlc_settings.lua'),
        /\nDLCSettings\.vmb = \{\n\tpackage_name = "resource_packages\/dlcs\/vmb",/
    );

    assert.deepEqual([read(content, MOD_TOOLS_PACKAGE), read(content, LEVEL_SETTINGS)], stock);
});

test('sync moves levels set up by older vmb versions out of the mod_tools files', () => {
    const stock = [
        read(content, MOD_TOOLS_PACKAGE),
        read(content, LEVEL_SETTINGS),
        read(content, 'scripts/settings/dlc_settings.lua')
    ];
    addLevel();
    fs.unlinkSync(`${content}/${VMB_LEVELS}`);

    // What older versions left: entries in the mod_tools package, level settings and DLC settings, and the old
    // statistics file
    const oldStatistics = 'scripts/settings/dlcs/mod_tools/statistics_definitions_mod_tools';
    writeFiles(content, {
        [MOD_TOOLS_PACKAGE]:
            'lua = [\n\t"scripts/settings/dlcs/mod_tools/level_settings_mod_tools"\n' +
            `\t"scripts/settings/terror_events/terror_events_${LEVEL}"\n\t"${LEVEL_DIR}/missions"\n` +
            `\t"${oldStatistics}"\n]\npackage = [\n\t"resource_packages/levels/${MOD}/${LEVEL}"\n]\n`,
        [LEVEL_SETTINGS]:
            stock[1] +
            `\n-- Generated by vmb\nLevelSettings.${LEVEL} = {\n\tlevel_name = "${LEVEL_DIR}/world",\n}\n\n` +
            `-- Extra settings\nfor key, value in pairs(require("${LEVEL_DIR}/level_settings")) do\n\tx = 1\nend\n`,
        'scripts/settings/dlc_settings.lua': stock[2].replace(
            'level_settings_mod_tools",',
            `level_settings_mod_tools",\n\t\tstatistics_definitions = {\n\t\t\t"${oldStatistics}",\n\t\t},`
        ),
        [`${oldStatistics}.lua`]: `add_level_statistics("${LEVEL}")\n`
    });

    const { done } = levelAdder.syncLevels(MOD);

    assert.ok(done.includes(`Moved ${LEVEL} out of the mod_tools DLC's files into vmb's own files`));
    assert.equal(read(content, MOD_TOOLS_PACKAGE), stock[0]);
    assert.equal(read(content, LEVEL_SETTINGS), stock[1]);
    assert.ok(!read(content, 'scripts/settings/dlc_settings.lua').includes(oldStatistics));
    assert.ok(!exists(content, `${oldStatistics}.lua`));
    assert.match(read(content, VMB_LEVELS), /\{ name = "my_level", mod = "test_mod" \}/);
});

test('add level and sync add editor_requires.lua to the Content, but keep one that is already there', () => {
    addLevel();
    assert.match(read(content, 'editor_requires.lua'), /\nrequire "scripts\/helpers\/dlc_utils"\n/);

    fs.unlinkSync(content + '/editor_requires.lua');
    levelAdder.syncLevels(MOD);
    assert.ok(exists(content, 'editor_requires.lua'));

    writeFiles(content, { 'editor_requires.lua': '-- mine\n' });
    addLevel('other_level');
    levelAdder.syncLevels(MOD);
    assert.equal(read(content, 'editor_requires.lua'), '-- mine\n');
});

test('adding a level again changes nothing', () => {
    addLevel();
    const files = () => [
        read(modDir, `scripts/mods/${MOD}/${MOD}_localization.lua`),
        read(content, VMB_LEVELS),
        read(content, VMB_PACKAGE),
        read(content, 'scripts/settings/dlc_settings.lua')
    ];
    const before = files();

    const done = addLevel();

    assert.deepEqual(done, [`Kept the level that is already in "${modDir}/${LEVEL_DIR}/world.level"`]);
    assert.deepEqual(files(), before);
});

test("a level's files that are already there are kept", () => {
    writeFiles(modDir, { [`${LEVEL_DIR}/missions.lua`]: 'return { mine = {} }\n' });
    addLevel();

    assert.equal(read(modDir, `${LEVEL_DIR}/missions.lua`), 'return { mine = {} }\n');
});

test('a name a level of the game already has is refused', () => {
    writeFiles(content, { 'scripts/settings/level_settings.lua': 'LevelSettings.military = {}\n' });

    assert.throws(() => addLevel('military'), /The game already has a level named "military"/);
    assert.ok(!exists(modDir, 'config.json'));
});

test('sync lists the tome once there is one, and warns until then', () => {
    addLevel();

    const { warnings } = levelAdder.syncLevels(MOD);
    assert.match(warnings[0], /my_level has no world\.tome yet/);

    writeFiles(modDir, { [`${LEVEL_DIR}/world.tome`]: 'tome' });
    const result = levelAdder.syncLevels(MOD);

    assert.deepEqual(result.warnings, []);
    assert.match(
        read(modDir, `resource_packages/${MOD}/${MOD}.package`),
        /tome = \[\n\t"levels\/test_mod\/my_level\/world"\n\]/
    );
    assert.match(read(content, `resource_packages/levels/${MOD}/${LEVEL}.package`), /tome = \[/);
});

test('sync makes again what the Content lost', () => {
    addLevel();
    fs.unlinkSync(content + `/scripts/settings/terror_events/terror_events_${LEVEL}.lua`);
    fs.rmdirSync(content + `/levels/${MOD}`);

    const { done } = levelAdder.syncLevels(MOD);

    assert.ok(exists(content, `scripts/settings/terror_events/terror_events_${LEVEL}.lua`));
    assert.equal(linkTarget(`levels/${MOD}`), `${modDir}/levels/${MOD}`.toLowerCase());
    assert.equal(done.length, 2);
});

test("sync links the mod's own sound banks too", () => {
    writeFiles(modDir, { [`wwise/${MOD}/bank.bnk`]: 'bank' });
    fs.mkdirSync(content + '/wwise');
    addLevel();

    assert.equal(linkTarget(`wwise/${MOD}`), `${modDir}/wwise/${MOD}`.toLowerCase());
    assert.ok(exists(content, `wwise/${MOD}/bank.bnk`));
});

test('a real folder where a link goes is an error', () => {
    fs.mkdirSync(content + `/levels/${MOD}`);

    assert.throws(() => addLevel(), /is a folder, not a link/);
});

test("remove level undoes add level, but keeps the level's folder", () => {
    const files = () => [
        read(modDir, `resource_packages/${MOD}/${MOD}.package`),
        read(modDir, `scripts/mods/${MOD}/${MOD}_localization.lua`),
        read(content, VMB_LEVELS),
        read(content, VMB_PACKAGE)
    ];
    addLevel('other_level');
    const withOther = files();
    addLevel();

    levelAdder.removeLevel(MOD, LEVEL);

    assert.deepEqual(files(), withOther);
    assert.deepEqual(modConfig.read(MOD).levels, { other_level: {} });
    assert.doesNotMatch(read(modDir, `scripts/mods/${MOD}/levels.lua`), /my_level/);
    assert.ok(!exists(content, `resource_packages/levels/${MOD}/${LEVEL}.package`));
    assert.ok(!exists(content, `scripts/settings/terror_events/terror_events_${LEVEL}.lua`));
    assert.match(read(content, VMB_LEVELS), /"other_level"/);
    assert.ok(exists(modDir, `${LEVEL_DIR}/world.level`));
});

test("removing a level the mod doesn't have is an error", () => {
    assert.throws(() => levelAdder.removeLevel(MOD, LEVEL), /test_mod has no level "my_level" in its config\.json/);
});

test("refresh makes the Content's links again, and only those it has with onlyLinked", () => {
    addLevel();
    writeFiles(modDir, { [`wwise/${MOD}/bank.bnk`]: 'bank' });
    fs.mkdirSync(content + '/wwise');

    assert.deepEqual(levelAdder.refreshLinks(MOD, true), [
        `Linked "${content}/levels/${MOD}" to "${modDir}/levels/${MOD}" again`
    ]);
    assert.ok(!exists(content, `wwise/${MOD}`));

    assert.equal(levelAdder.refreshLinks(MOD).length, 2);
    assert.equal(linkTarget(`wwise/${MOD}`), `${modDir}/wwise/${MOD}`.toLowerCase());
});

test('missingSetup is empty after add level, and names what sync would add back', () => {
    addLevel();
    assert.deepEqual(levelAdder.missingSetup(MOD, LEVEL), []);

    fs.rmdirSync(`${content}/levels/${MOD}`);
    fs.unlinkSync(`${content}/resource_packages/levels/${MOD}/${LEVEL}.package`);
    fs.unlinkSync(`${content}/editor_requires.lua`);

    assert.deepEqual(levelAdder.missingSetup(MOD, LEVEL), [
        `link to levels/${MOD}`,
        'level package',
        'editor_requires.lua'
    ]);

    levelAdder.syncLevels(MOD);
    assert.deepEqual(levelAdder.missingSetup(MOD, LEVEL), []);
});

test('missingSetup names everything for a level that was never added', () => {
    assert.deepEqual(levelAdder.missingSetup(MOD, LEVEL), [
        `link to levels/${MOD}`,
        'level package',
        'terror events file',
        'entry in vmb_levels.lua',
        'DLCSettings.vmb entry',
        'editor_requires.lua'
    ]);
});

test('sync links the Content to the mod again after the mod moves', () => {
    addLevel();
    const movedDir = dir + '/moved/' + MOD;
    fs.mkdirSync(dir + '/moved');
    fs.renameSync(modDir, movedDir);
    config.set('modsDir', dir + '/moved');

    levelAdder.syncLevels(MOD);

    assert.equal(linkTarget(`levels/${MOD}`), `${movedDir}/levels/${MOD}`.toLowerCase());
});

test("sync won't replace a link to another folder that exists", () => {
    addLevel();
    const otherDir = dir + '/other/' + MOD;
    fs.mkdirSync(`${otherDir}/levels/${MOD}`, { recursive: true });
    config.set('modsDir', dir + '/other');
    modConfig.write(MOD, { levels: { [LEVEL]: {} }, resolve: {} });

    assert.throws(() => levelAdder.syncLevels(MOD), /already exists and links to/);
});

test('remove level can be retried after it fails in the Content', () => {
    addLevel();

    // A folder where vmb.package goes makes writing it fail
    fs.unlinkSync(`${content}/${VMB_PACKAGE}`);
    fs.mkdirSync(`${content}/${VMB_PACKAGE}`);

    assert.throws(() => levelAdder.removeLevel(MOD, LEVEL));
    assert.ok(modConfig.read(MOD).levels[LEVEL]);

    fs.rmdirSync(`${content}/${VMB_PACKAGE}`);
    levelAdder.removeLevel(MOD, LEVEL);

    assert.ok(!modConfig.read(MOD).levels[LEVEL]);
    assert.doesNotMatch(read(content, VMB_LEVELS), /my_level/);
});

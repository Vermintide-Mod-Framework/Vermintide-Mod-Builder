import fs from 'node:fs';
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import * as levelAdder from '../src/tools/level_adder.js';
import * as modConfig from '../src/tools/mod_config.js';
import { makeTempDir, writeFiles, read, exists, removeTempDir, makeContent, makeMod } from './helpers.js';

const MOD = 'test_mod';
const LEVEL = 'my_level';
const LEVEL_DIR = `levels/${MOD}/${LEVEL}`;
const STATISTICS = 'scripts/settings/dlcs/mod_tools/statistics_definitions_mod_tools.lua';
const LEVEL_SETTINGS = 'scripts/settings/dlcs/mod_tools/level_settings_mod_tools.lua';
const MOD_TOOLS_PACKAGE = 'resource_packages/dlcs/mod_tools.package';

let dir, content, modDir;

beforeEach(() => {
    dir = makeTempDir();
    content = dir + '/content';
    modDir = dir + '/mods/' + MOD;
    makeContent(content);
    makeMod(modDir, MOD);
});

afterEach(() => removeTempDir(dir));

function addLevel(levelName = LEVEL) {
    return levelAdder.addLevel(content, modDir, MOD, levelName);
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
    assert.deepEqual(modConfig.read(modDir).levels, { [LEVEL]: {} });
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

test('add level sets the Content up for the level', () => {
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

    const modTools = read(content, MOD_TOOLS_PACKAGE);
    assert.match(modTools, /"resource_packages\/levels\/test_mod\/my_level"/);
    assert.match(modTools, /"scripts\/settings\/terror_events\/terror_events_my_level"/);
    assert.match(modTools, /"scripts\/settings\/dlcs\/mod_tools\/statistics_definitions_mod_tools"/);

    const levelSettings = read(content, LEVEL_SETTINGS);
    assert.match(levelSettings, /LevelSettings\.my_level = \{\n\tdisplay_name = "my_level",/);
    assert.match(levelSettings, /pairs\(require\("levels\/test_mod\/my_level\/level_settings"\)\)/);

    assert.match(read(content, STATISTICS), /\nadd_level_statistics\("my_level"\)\n$/);
    assert.match(
        read(content, 'scripts/settings/dlc_settings.lua'),
        /level_settings_mod_tools",\n\t\tstatistics_definitions = \{\n\t\t\t"scripts\/settings\/dlcs\/mod_tools\/statistics_definitions_mod_tools",\n\t\t\},/
    );
});

test('add level and sync add editor_requires.lua to the Content, but keep one that is already there', () => {
    addLevel();
    assert.match(read(content, 'editor_requires.lua'), /\nrequire "scripts\/helpers\/dlc_utils"\n/);

    fs.unlinkSync(content + '/editor_requires.lua');
    levelAdder.syncLevels(content, modDir, MOD);
    assert.ok(exists(content, 'editor_requires.lua'));

    writeFiles(content, { 'editor_requires.lua': '-- mine\n' });
    addLevel('other_level');
    levelAdder.syncLevels(content, modDir, MOD);
    assert.equal(read(content, 'editor_requires.lua'), '-- mine\n');
});

test('adding a level again changes nothing', () => {
    addLevel();
    const before = [
        read(modDir, `scripts/mods/${MOD}/${MOD}_localization.lua`),
        read(content, LEVEL_SETTINGS),
        read(content, MOD_TOOLS_PACKAGE),
        read(content, 'scripts/settings/dlc_settings.lua'),
        read(content, STATISTICS)
    ];

    const done = addLevel();

    assert.deepEqual(done, [`Kept the level that is already in "${modDir}/${LEVEL_DIR}/world.level"`]);
    assert.deepEqual(
        [
            read(modDir, `scripts/mods/${MOD}/${MOD}_localization.lua`),
            read(content, LEVEL_SETTINGS),
            read(content, MOD_TOOLS_PACKAGE),
            read(content, 'scripts/settings/dlc_settings.lua'),
            read(content, STATISTICS)
        ],
        before
    );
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

    const { warnings } = levelAdder.syncLevels(content, modDir, MOD);
    assert.match(warnings[0], /my_level has no world\.tome yet/);

    writeFiles(modDir, { [`${LEVEL_DIR}/world.tome`]: 'tome' });
    const result = levelAdder.syncLevels(content, modDir, MOD);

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

    const { done } = levelAdder.syncLevels(content, modDir, MOD);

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
    const before = [
        read(modDir, `resource_packages/${MOD}/${MOD}.package`),
        read(modDir, `scripts/mods/${MOD}/${MOD}_localization.lua`),
        read(content, LEVEL_SETTINGS),
        read(content, MOD_TOOLS_PACKAGE)
    ];
    addLevel('other_level');
    const withOther = [
        read(modDir, `resource_packages/${MOD}/${MOD}.package`),
        read(modDir, `scripts/mods/${MOD}/${MOD}_localization.lua`),
        read(content, LEVEL_SETTINGS),
        read(content, MOD_TOOLS_PACKAGE)
    ];
    addLevel();

    levelAdder.removeLevel(content, modDir, MOD, LEVEL);

    assert.deepEqual(
        [
            read(modDir, `resource_packages/${MOD}/${MOD}.package`),
            read(modDir, `scripts/mods/${MOD}/${MOD}_localization.lua`),
            read(content, LEVEL_SETTINGS),
            read(content, MOD_TOOLS_PACKAGE)
        ],
        withOther
    );
    assert.notDeepEqual(withOther, before);
    assert.deepEqual(modConfig.read(modDir).levels, { other_level: {} });
    assert.doesNotMatch(read(modDir, `scripts/mods/${MOD}/levels.lua`), /my_level/);
    assert.ok(!exists(content, `resource_packages/levels/${MOD}/${LEVEL}.package`));
    assert.ok(!exists(content, `scripts/settings/terror_events/terror_events_${LEVEL}.lua`));
    assert.doesNotMatch(read(content, STATISTICS), /"my_level"/);
    assert.match(read(content, STATISTICS), /add_level_statistics\("other_level"\)/);
    assert.ok(exists(modDir, `${LEVEL_DIR}/world.level`));
});

test("removing a level the mod doesn't have is an error", () => {
    assert.throws(
        () => levelAdder.removeLevel(content, modDir, MOD, LEVEL),
        /test_mod has no level "my_level" in its config\.json/
    );
});

test("refresh makes the Content's links again, and only those it has with onlyLinked", () => {
    addLevel();
    writeFiles(modDir, { [`wwise/${MOD}/bank.bnk`]: 'bank' });
    fs.mkdirSync(content + '/wwise');

    assert.deepEqual(levelAdder.refreshLinks(content, modDir, MOD, true), [
        `Linked "${content}/levels/${MOD}" to "${modDir}/levels/${MOD}" again`
    ]);
    assert.ok(!exists(content, `wwise/${MOD}`));

    assert.equal(levelAdder.refreshLinks(content, modDir, MOD).length, 2);
    assert.equal(linkTarget(`wwise/${MOD}`), `${modDir}/wwise/${MOD}`.toLowerCase());
});

test('missingSetup is empty after add level, and names what sync would add back', () => {
    addLevel();
    assert.deepEqual(levelAdder.missingSetup(content, modDir, MOD, LEVEL), []);

    fs.rmdirSync(`${content}/levels/${MOD}`);
    fs.unlinkSync(`${content}/resource_packages/levels/${MOD}/${LEVEL}.package`);
    fs.unlinkSync(`${content}/editor_requires.lua`);

    assert.deepEqual(levelAdder.missingSetup(content, modDir, MOD, LEVEL), [
        `link to levels/${MOD}`,
        'level package',
        'editor_requires.lua'
    ]);

    levelAdder.syncLevels(content, modDir, MOD);
    assert.deepEqual(levelAdder.missingSetup(content, modDir, MOD, LEVEL), []);
});

test('missingSetup names everything for a level that was never added', () => {
    assert.deepEqual(levelAdder.missingSetup(content, modDir, MOD, LEVEL), [
        `link to levels/${MOD}`,
        'level package',
        'entry in mod_tools.package',
        'LevelSettings entry',
        'level statistics',
        'editor_requires.lua'
    ]);
});

test('sync links the Content to the mod again after the mod moves', () => {
    addLevel();
    const movedDir = dir + '/moved/' + MOD;
    fs.mkdirSync(dir + '/moved');
    fs.renameSync(modDir, movedDir);

    levelAdder.syncLevels(content, movedDir, MOD);

    assert.equal(linkTarget(`levels/${MOD}`), `${movedDir}/levels/${MOD}`.toLowerCase());
});

test("sync won't replace a link to another folder that exists", () => {
    addLevel();
    const otherDir = dir + '/other/' + MOD;
    fs.mkdirSync(`${otherDir}/levels/${MOD}`, { recursive: true });
    modConfig.write(otherDir, { levels: { [LEVEL]: {} }, resolve: {} });

    assert.throws(() => levelAdder.syncLevels(content, otherDir, MOD), /already exists and links to/);
});

test('remove level can be retried after it fails in the Content', () => {
    addLevel();
    const levelSettings = read(content, LEVEL_SETTINGS);
    fs.unlinkSync(`${content}/${LEVEL_SETTINGS}`);

    assert.throws(() => levelAdder.removeLevel(content, modDir, MOD, LEVEL));
    assert.ok(modConfig.read(modDir).levels[LEVEL]);

    writeFiles(content, { [LEVEL_SETTINGS]: levelSettings });
    levelAdder.removeLevel(content, modDir, MOD, LEVEL);

    assert.ok(!modConfig.read(modDir).levels[LEVEL]);
    assert.ok(!read(content, LEVEL_SETTINGS).includes(`LevelSettings.${LEVEL}`));
});

import fs from 'node:fs';
import zlib from 'node:zlib';
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import * as config from '../src/modules/config.js';
import * as bundles from '../src/lib/bundles.js';
import * as levelsPackage from '../src/tools/levels_package.js';
import { makeTempDir, writeFiles, read, removeTempDir, makeMod } from './helpers.js';

const MOD = 'test_mod';
const WORLD_A = `levels/${MOD}/level_a/world`;
const WORLD_B = `levels/${MOD}/level_b/world`;
const ROOM = `levels/${MOD}/rooms/room/world`;
const PACKAGE = `resource_packages/${MOD}/levels`;
const LEVELS_PACKAGE = `${PACKAGE}.package`;
const MOD_PACKAGE = `resource_packages/${MOD}/${MOD}.package`;
const HEADER = "// Written by vmb sync. Don't edit it. The next sync replaces it.\n";

let dir, modDir, contentDir, toolsDir, gameBundleDir;

beforeEach(() => {
    dir = makeTempDir();
    modDir = `${dir}/mods/${MOD}`;
    contentDir = `${dir}/content`;
    toolsDir = `${dir}/tools`;
    gameBundleDir = `${dir}/steamapps/common/Warhammer Vermintide 2/bundle`;
    makeMod(modDir, MOD);
    writeFiles(modDir, {
        'config.json': JSON.stringify({ levels: { level_a: {}, level_b: {} } }),
        [`${WORLD_A}.level`]: '',
        [`${WORLD_B}.level`]: '',
        [`${ROOM}.level`]: '',
        [`levels/${MOD}/.hidden/world.level`]: ''
    });
    writeFiles(contentDir, { 'readme.txt': '' });
    writeFiles(toolsDir, { [`${config.get('compilerDir')}/${config.get('compilerExe')}`]: '' });
    writeFiles(gameBundleDir, { 'compression.dictionary': 'not used for zlib bundles' });
    config.set(
        'modsDir',
        `${dir}/mods`,
        'contentDir',
        contentDir,
        'sourceDirs',
        [],
        'useFallback',
        true,
        'fallbackToolsDir',
        toolsDir,
        'fallbackSteamAppsDir',
        `${dir}/steamapps`
    );
});

afterEach(() => removeTempDir(dir));

// A bundle file like the compiler writes: one zlib chunk with the list of [type, name, size]
function writeBundle(folder, packageName, resources) {
    const data = Buffer.alloc(0x104 + 24 * resources.length);
    data.writeUInt32LE(resources.length, 0);

    resources.forEach(([type, name, size], i) => {
        const offset = 0x104 + 24 * i;
        data.writeBigUInt64LE(BigInt(`0x${bundles.nameHash(type)}`), offset);
        data.writeBigUInt64LE(BigInt(`0x${bundles.nameHash(name)}`), offset + 8);
        data.writeUInt32LE(size, offset + 20);
    });

    const chunk = zlib.deflateSync(data);
    const header = Buffer.alloc(16);
    header.writeUInt32LE(0xf0000006, 0);
    header.writeUInt32LE(data.length, 4);
    header.writeUInt32LE(chunk.length, 12);

    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(`${folder}/${bundles.nameHash(packageName)}`, Buffer.concat([header, chunk]));
}

function levelSettings(levelName, packages) {
    const list = packages.map(name => `"${name}"`).join(', ');
    writeFiles(modDir, {
        [`levels/${MOD}/${levelName}/level_settings.lua`]: `return {\n\tpackages = { ${list} },\n}\n`
    });
}

test('nameHash is the hash the engine uses for names', () => {
    assert.equal(bundles.nameHash('navdata'), '169de9566953d264');
    assert.equal(bundles.nameHash('tome'), '19c792357c99f49b');
    assert.equal(bundles.nameHash('resource_packages/red_moon_inn/red_moon_inn'), '259ec509786bf8db');
});

test('readTable reads the type, name and size of each resource in a bundle', () => {
    writeBundle(dir, 'some_package', [
        ['unit', 'units/a', 10],
        ['material', 'materials/b', 20]
    ]);

    assert.deepEqual(bundles.readTable(`${dir}/${bundles.nameHash('some_package')}`), [
        { type: bundles.nameHash('unit'), name: bundles.nameHash('units/a'), size: 10 },
        { type: bundles.nameHash('material'), name: bundles.nameHash('materials/b'), size: 20 }
    ]);
});

test("a level's packages come from level.lua before level_settings.lua, and Lua comments are ignored", () => {
    levelSettings('level_a', ['resource_packages/a']);
    assert.deepEqual(levelsPackage.levelSettingsPackages(MOD, 'level_a'), ['resource_packages/a']);

    writeFiles(modDir, {
        [`levels/${MOD}/level_a/level.lua`]:
            '-- packages = { "resource_packages/not_this" }\nreturn {\n\tpackages = { "resource_packages/b", \'resource_packages/c\' },\n}\n'
    });
    assert.deepEqual(levelsPackage.levelSettingsPackages(MOD, 'level_a'), [
        'resource_packages/b',
        'resource_packages/c'
    ]);
});

test('the levels package lists every level and tome under the levels folder', async () => {
    writeFiles(modDir, { [`${WORLD_B}.tome`]: 'tome' });

    const result = await levelsPackage.write(MOD, false);

    assert.equal(result.changed, true);
    assert.equal(result.count, 4);
    assert.equal(
        read(modDir, LEVELS_PACKAGE),
        `${HEADER}\npackage = [\n\t"${PACKAGE}"\n]\n\n` +
            `level = [\n\t"${WORLD_A}"\n\t"${WORLD_B}"\n\t"${ROOM}"\n]\n\ntome = [\n\t"${WORLD_B}"\n]\n`
    );

    assert.equal((await levelsPackage.write(MOD, false)).changed, false);
});

test("the levels package leaves out the levels and tomes that the mod's own package lists", async () => {
    writeFiles(modDir, {
        [`${WORLD_B}.tome`]: 'tome',
        [MOD_PACKAGE]: `level = [\n\t"${WORLD_B}"\n]\n\ntome = [\n\t"${WORLD_B}"\n]\n`
    });

    await levelsPackage.write(MOD, false);

    assert.equal(
        read(modDir, LEVELS_PACKAGE),
        `${HEADER}\npackage = [\n\t"${PACKAGE}"\n]\n\nlevel = [\n\t"${WORLD_A}"\n\t"${ROOM}"\n]\n`
    );

    await levelsPackage.write(MOD, true);
    assert.doesNotMatch(read(modDir, LEVELS_PACKAGE), new RegExp(WORLD_B));
});

test("an externalized levels package lists what the levels use, minus what's loaded when they load", async () => {
    levelSettings('level_a', ['resource_packages/levels/x', 'resource_packages/levels/y']);
    levelSettings('level_b', ['resource_packages/levels/x']);
    writeFiles(modDir, {
        [`${WORLD_A}.level`]: '"units/always" "units/from_x" "units/from_y" "units/own" "units/game" "core/units/c"',
        [`${WORLD_A}.tome`]: '',
        [`${WORLD_A}.NavData`]: '',
        'units/own.unit': '"materials/own"',
        // A unit's flow is part of the unit
        'units/own.flow': '',
        'materials/own.material': '"textures/own_3p"',
        // A texture names its source image, which shares its name with another texture
        'textures/own_3p.texture': '"textures/own"',
        'textures/own.texture': '',
        // Preview files in the editors' own files aren't used
        'materials/own.particle_editor': '"units/preview"',
        'units/preview.unit': '',
        'units/shared.unit': '',
        [MOD_PACKAGE]: `mod = [\n\t"${MOD}"\n]\n\nunit = [\n\t"units/shared"\n]\n`,
        [`${WORLD_B}.level`]: '"units/shared"'
    });
    writeFiles(contentDir, {
        'units/always.unit': '',
        'units/always.bsi': '',
        'units/from_x.unit': '',
        'units/from_y.unit': '',
        'units/game.unit': ''
    });
    writeFiles(toolsDir, { 'sdk/core/units/c.unit': '' });
    writeBundle(gameBundleDir, 'resource_packages/ingame', [['unit', 'units/always', 1]]);
    writeBundle(gameBundleDir, 'resource_packages/levels/x', [['unit', 'units/from_x', 1]]);
    writeBundle(gameBundleDir, 'resource_packages/levels/y', [['unit', 'units/from_y', 1]]);

    const result = await levelsPackage.write(MOD, true);

    assert.deepEqual(result.missingPackages, []);
    assert.equal(
        read(modDir, LEVELS_PACKAGE),
        `${HEADER}// externalize_dependencies is on. Only what's listed here goes in the bundle.\n\n` +
            `IGNORE_DEPENDENCIES = true\n\npackage = [\n\t"${PACKAGE}"\n]\n\n` +
            `level = [\n\t"${WORLD_A}"\n\t"${WORLD_B}"\n\t"${ROOM}"\n]\n\n` +
            `material = [\n\t"materials/own"\n]\n\nnavdata = [\n\t"${WORLD_A}"\n]\n\n` +
            `texture = [\n\t"textures/own_3p"\n]\n\ntome = [\n\t"${WORLD_A}"\n]\n\n` +
            `unit = [\n\t"core/units/c"\n\t"units/from_y"\n\t"units/game"\n\t"units/own"\n]\n`
    );
});

test('a game package that every level lists but the game lacks is returned', async () => {
    levelSettings('level_a', ['resource_packages/nope']);
    levelSettings('level_b', ['resource_packages/nope']);

    assert.deepEqual((await levelsPackage.write(MOD, true)).missingPackages, ['resource_packages/nope']);
});

test('suggestPackages ranks the game packages by how much of an externalized levels package they have', async () => {
    assert.equal(await levelsPackage.suggestPackages(MOD), null);

    writeFiles(modDir, {
        [LEVELS_PACKAGE]: `IGNORE_DEPENDENCIES = true\n\nunit = [\n\t"units/a"\n\t"units/b"\n]\n`
    });
    writeFiles(contentDir, { 'resource_packages/two.package': '' });
    writeBundle(gameBundleDir, 'resource_packages/one', [['unit', 'units/a', 1]]);
    writeBundle(gameBundleDir, 'resource_packages/two', [
        ['unit', 'units/a', 1],
        ['unit', 'units/b', 1]
    ]);

    const { listed, packages } = await levelsPackage.suggestPackages(MOD);

    assert.equal(listed, 2);
    assert.deepEqual(
        packages.map(({ name, count }) => [name, count]),
        [
            ['resource_packages/two', 2],
            [bundles.nameHash('resource_packages/one'), 1]
        ]
    );
});

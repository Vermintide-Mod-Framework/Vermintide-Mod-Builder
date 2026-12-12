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
const HEADER = '// Written by vmb generate. To change it, edit config.json and run vmb generate.\n';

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
        'toolsDir',
        undefined,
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

// Sets the game packages config.json lists for the mod
function modPackages(packages) {
    writeFiles(modDir, {
        'config.json': JSON.stringify({ levels: { level_a: {}, level_b: {} }, generate: { packages } })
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
        [MOD_PACKAGE]: `level = [\n\t"${WORLD_B}",\n\t/* "${ROOM}" */\n]\n\ntome = [\n\t"${WORLD_B}"\n]\n`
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
    modPackages(['resource_packages/levels/x']);
    writeFiles(modDir, {
        // Only the packages in config.json count
        [`levels/${MOD}/level_a/level_settings.lua`]: 'return { packages = { "resource_packages/levels/y" } }',
        [`levels/${MOD}/level_b/level_settings.lua`]: 'return { packages = { "resource_packages/levels/y" } }',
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
        `${HEADER}// The bundle has only what this file lists, since externalize_dependencies is on.\n\n` +
            `IGNORE_DEPENDENCIES = true\n\npackage = [\n\t"${PACKAGE}"\n]\n\n` +
            `level = [\n\t"${WORLD_A}"\n\t"${WORLD_B}"\n\t"${ROOM}"\n]\n\n` +
            `material = [\n\t"materials/own"\n]\n\nnavdata = [\n\t"${WORLD_A}"\n]\n\n` +
            `texture = [\n\t"textures/own_3p"\n]\n\ntome = [\n\t"${WORLD_A}"\n]\n\n` +
            `unit = [\n\t"core/units/c"\n\t"units/from_y"\n\t"units/game"\n\t"units/own"\n]\n`
    );
});

test('a game package that every level lists but the game lacks is returned', async () => {
    modPackages(['resource_packages/nope']);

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

// A game bank and the Content's metadata that says which bank has which event
function gameBank(bank, event) {
    writeFiles(contentDir, {
        'wwise/project.wwise_metadata': `banks = {\n\t${bank} = {\n\t\tevents = [ "${event}" ]\n\t}\n}\n`,
        [`wwise/${bank}.wwise_dep`]: `win32 = { banks = [ "wwise/${bank}" ] }\n`,
        [`wwise/${bank}.wwise_bank`]: 'bank'
    });
}

test('the levels package lists the banks the levels play sounds from', async () => {
    gameBank('level_x', 'Play_x');
    writeFiles(modDir, { [`${WORLD_A}.level`]: '"Play_x"' });

    await levelsPackage.write(MOD, false);
    assert.match(read(modDir, LEVELS_PACKAGE), /\nwwise_dep = \[\n\t"wwise\/level_x"\n\]\n/);

    await levelsPackage.write(MOD, true);
    assert.match(read(modDir, LEVELS_PACKAGE), /\nwwise_bank = \[\n\t"wwise\/level_x"\n\]\n/);
    assert.match(read(modDir, LEVELS_PACKAGE), /\nwwise_dep = \[\n\t"wwise\/level_x"\n\]\n/);

    // A bank the mod's own package lists loads with it instead
    writeFiles(modDir, { [MOD_PACKAGE]: 'wwise_dep = [\n\t"wwise/level_x"\n]\n' });

    await levelsPackage.write(MOD, false);
    assert.doesNotMatch(read(modDir, LEVELS_PACKAGE), /wwise/);

    await levelsPackage.write(MOD, true);
    assert.doesNotMatch(read(modDir, LEVELS_PACKAGE), /wwise/);
});

test('levels_package entries go in the levels package, and one that names nothing is an error', async () => {
    writeFiles(modDir, {
        'config.json': JSON.stringify({
            levels: { level_a: {}, level_b: {} },
            generate: { levels_package: ['units/spawned'] }
        }),
        'units/spawned.unit': '"materials/spawned"',
        'materials/spawned.material': ''
    });

    await levelsPackage.write(MOD, false);
    assert.match(read(modDir, LEVELS_PACKAGE), /\nunit = \[\n\t"units\/spawned"\n\]\n/);
    assert.doesNotMatch(read(modDir, LEVELS_PACKAGE), /materials\/spawned/);

    await levelsPackage.write(MOD, true);
    assert.match(read(modDir, LEVELS_PACKAGE), /\nmaterial = \[\n\t"materials\/spawned"\n\]\n/);

    writeFiles(modDir, {
        'config.json': JSON.stringify({
            levels: { level_a: {}, level_b: {} },
            generate: { levels_package: ['units/nothing'] }
        })
    });
    await assert.rejects(levelsPackage.write(MOD, false), /Nothing in the mod or the game is named "units\/nothing"/);
});

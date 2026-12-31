import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import * as cl from '../src/modules/cl.js';
import * as cfg from '../src/modules/cfg.js';
import * as config from '../src/modules/config.js';
import * as sources from '../src/tools/sources.js';
import { makeTempDir, writeFiles, read, exists, removeTempDir } from './helpers.js';

let dir, content, modDir;

// Fake Content where a unit references its material, the material its texture, etc. The mod's level places the
// barrel, and its Lua references a rat, a game package and a game script.
beforeEach(() => {
    dir = makeTempDir();
    content = dir + '/content';
    modDir = dir + '/mods/my_mod';
    config.set('modsDir', dir + '/mods', 'contentDir', content, 'sourceDirs', [], 'includeDotFiles', false);
    cl.init([]);
    cfg.init();

    writeFiles(content, {
        'global.script_flow_nodes': 'nodes = []',
        'units/props/barrel/barrel.unit': 'material = "units/props/barrel/barrel_mat"\n',
        'units/props/barrel/barrel.bsi': 'geometry',
        'units/props/barrel/barrel_mat.material': 'texture = "textures/barrel_df"\n',
        'textures/barrel_df.texture': 'input = "textures/barrel_df"\n',
        'textures/barrel_df.dds': 'binary "units/never/read"',
        'units/enemies/rat/rat.unit': 'rat\n',
        'units/extra/crate.unit': 'texture = "textures/crate_df"\n',
        'units/extra/crate.bsi': 'geometry',
        'textures/crate_df.texture': 'crate\n',
        'resource_packages/game_package.package': 'unit = [ "units/extra/crate" ]\n',
        'scripts/game_script.lua': 'require("units/extra/crate")\n'
    });

    writeFiles(modDir, {
        'levels/my_mod/my_level/world.level': 'type = "units/props/barrel/barrel"\n',
        'scripts/mods/my_mod/my_mod.lua':
            'spawn("units/enemies/rat/rat")\nload("resource_packages/game_package")\nrequire("scripts/game_script")\n'
    });
});

afterEach(() => removeTempDir(dir));

function listed() {
    return read(modDir, 'sources.txt').trim().split('\n');
}

function setDependencies(settings) {
    writeFiles(modDir, { 'config.json': JSON.stringify({ levels: {}, dependencies: settings }) });
}

test('lists what the mod refers to and what that refers to, and never game Lua or packages', async () => {
    const { count, changed } = await sources.write('my_mod');

    assert.deepEqual(listed(), [
        'global.script_flow_nodes',
        'textures/barrel_df.dds',
        'textures/barrel_df.texture',
        'units/enemies/rat/rat.unit',
        'units/props/barrel/barrel.bsi',
        'units/props/barrel/barrel.unit',
        'units/props/barrel/barrel_mat.material'
    ]);
    assert.equal(count, 7);
    assert.equal(changed, true);
});

test('writes the list only when it changes', async () => {
    await sources.write('my_mod');

    assert.equal((await sources.write('my_mod')).changed, false);
});

test('exclude leaves out what matches, and what only it refers to', async () => {
    setDependencies({ exclude: ['units/enemies/**', 'units/props/barrel/barrel_mat'] });
    await sources.write('my_mod');

    assert.deepEqual(listed(), [
        'global.script_flow_nodes',
        'units/props/barrel/barrel.bsi',
        'units/props/barrel/barrel.unit'
    ]);
});

test('include takes what matches and follows it, with * for part of a name', async () => {
    setDependencies({ include: ['units/extra/*.unit'] });
    await sources.write('my_mod');

    const files = listed();
    assert.ok(files.includes('units/extra/crate.unit'));
    assert.ok(files.includes('textures/crate_df.texture'));
    assert.ok(!files.includes('units/extra/crate.bsi'), 'only the .unit matches *.unit');
});

test('include stops on a name that matches nothing', async () => {
    setDependencies({ include: ['units/extra/crate', 'units/misspelled'] });

    await assert.rejects(sources.write('my_mod'), /Nothing in the game is named "units\/misspelled"/);
});

test('include without a wildcard takes the resource with every extension', async () => {
    setDependencies({ include: ['units/extra/crate'] });
    await sources.write('my_mod');

    const files = listed();
    assert.ok(files.includes('units/extra/crate.unit'));
    assert.ok(files.includes('units/extra/crate.bsi'));
});

test('exclude wins over include', async () => {
    setDependencies({ include: ['units/extra/crate'], exclude: ['units/extra/**'] });
    await sources.write('my_mod');

    assert.ok(!listed().some(file => file.startsWith('units/extra/')));
});

test("a setting that isn't a list of paths is an error", async () => {
    setDependencies({ exclude: 'units/**' });

    await assert.rejects(sources.write('my_mod'), /"dependencies\.exclude" .* must be a list of resource paths/);
});

test("the mod's own copy of a game file isn't listed, and is the one staged", async () => {
    writeFiles(modDir, { 'units/props/barrel/barrel.unit': 'mine\n' });
    await sources.write('my_mod');

    assert.ok(!listed().includes('units/props/barrel/barrel.unit'));
    assert.ok(!listed().includes('units/props/barrel/barrel_mat.material'));

    writeFiles(modDir, { 'sources.txt': 'units/props/barrel/barrel.unit\n' });
    await sources.stage('my_mod', `${dir}/staging`);

    assert.equal(read(`${dir}/staging`, 'units/props/barrel/barrel.unit'), 'mine\n');
});

test("ignored_dirs aren't staged, since generate doesn't list what they use", async () => {
    writeFiles(content, { 'units/art_only/thing.unit': 'thing\n' });
    writeFiles(modDir, {
        'config.json': '{ "ignored_dirs": ["art"] }',
        'art/model.unit': 'type = "units/art_only/thing"\n'
    });
    await sources.write('my_mod');
    assert.ok(!listed().includes('units/art_only/thing.unit'));

    await sources.stage('my_mod', `${dir}/staging`);

    assert.ok(!exists(`${dir}/staging`, 'art/model.unit'));
});

test("the level editor's own files aren't staged, and ones staged before are removed", async () => {
    const editorFiles = {
        'levels/my_mod/my_level/world-1.level.backup': 'backup',
        'levels/my_mod/my_level/world.umbrascene': 'scene',
        'levels/my_mod/my_level/world.part.0.ClientInput': 'input',
        'levels/my_mod/my_level/Generator.DataIndex': 'index',
        'levels/my_mod/my_level/Generator.GenIO': 'io'
    };

    writeFiles(modDir, { ...editorFiles, 'levels/my_mod/my_level/world.tome': 'tome' });
    writeFiles(`${dir}/staging`, { 'levels/my_mod/my_level/world.umbrascene': 'old scene' });

    await sources.stage('my_mod', `${dir}/staging`);

    for (const file of Object.keys(editorFiles)) {
        assert.ok(!exists(`${dir}/staging`, file), file);
    }

    assert.equal(read(`${dir}/staging`, 'levels/my_mod/my_level/world.tome'), 'tome');
    assert.ok(exists(`${dir}/staging`, 'levels/my_mod/my_level/world.level'));
});

test('a file renamed in case only is staged under its new name', async () => {
    writeFiles(modDir, { 'scripts/mods/my_mod/level.lua': 'old\n' });
    await sources.stage('my_mod', `${dir}/staging`);

    fs.renameSync(`${modDir}/scripts/mods/my_mod/level.lua`, `${modDir}/scripts/mods/my_mod/Level.lua`);
    await sources.stage('my_mod', `${dir}/staging`);

    assert.ok(fs.readdirSync(`${dir}/staging/scripts/mods/my_mod`).includes('Level.lua'));
    assert.ok(!fs.readdirSync(`${dir}/staging/scripts/mods/my_mod`).includes('level.lua'));
});

test('single-quoted paths are followed too', async () => {
    writeFiles(modDir, { 'scripts/mods/my_mod/my_mod.lua': "spawn('units/enemies/rat/rat')\n" });
    await sources.write('my_mod');

    assert.ok(listed().includes('units/enemies/rat/rat.unit'));
});

test('a wildcard reference takes every resource in its folder, and follows them', async () => {
    writeFiles(modDir, {
        'resource_packages/my_mod/my_mod.package': 'unit = [\n\t"units/props/barrel/*"\n]\n',
        'scripts/mods/my_mod/my_mod.lua': ''
    });
    writeFiles(content, { 'units/props/barrel/keg.unit': 'keg\n' });
    await sources.write('my_mod');

    for (const file of [
        'units/props/barrel/barrel.unit',
        'units/props/barrel/keg.unit',
        'textures/barrel_df.texture'
    ]) {
        assert.ok(listed().includes(file), file);
    }
});

test('references find files whatever their case', async () => {
    writeFiles(content, { 'environment/textures/Skydome_Blue.texture': 'sky\n' });
    writeFiles(modDir, { 'scripts/mods/my_mod/my_mod.lua': 'load("environment/textures/skydome_blue")\n' });
    await sources.write('my_mod');

    assert.ok(listed().includes('environment/textures/Skydome_Blue.texture'));
});

test("dot folders and the mod's ignored_dirs aren't scanned", async () => {
    writeFiles(modDir, {
        'scripts/mods/my_mod/my_mod.lua': '',
        '.git/notes': '"units/enemies/rat/rat"',
        'art/notes.txt': '"units/extra/crate"',
        'config.json': '{ "ignored_dirs": ["art"] }'
    });
    await sources.write('my_mod');

    assert.ok(!listed().includes('units/enemies/rat/rat.unit'));
    assert.ok(!listed().includes('units/extra/crate.unit'));
});

test('staging keeps a listed file whose folder is already staged with different capitals', async () => {
    writeFiles(modDir, { 'sources.txt': 'units/props/barrel/barrel.unit\n' });
    writeFiles(`${dir}/staging`, { 'Units/Props/Barrel/barrel.unit': 'old' });

    await sources.stage('my_mod', `${dir}/staging`);

    assert.equal(
        read(`${dir}/staging`, 'units/props/barrel/barrel.unit'),
        'material = "units/props/barrel/barrel_mat"\n'
    );
});

// As if the Content isn't installed, with a source_dirs folder that has a crate
function removeContent() {
    writeFiles(`${dir}/extra`, { 'units/extra/crate.unit': 'crate\n' });
    config.set('contentDir', undefined, 'useFallback', true, 'fallbackContentDir', `${dir}/no_content`, 'sourceDirs', [
        `${dir}/extra`
    ]);
}

test("without the Content, generate searches source_dirs and keeps the listed files it can't check", async () => {
    await sources.write('my_mod');
    const before = listed();
    removeContent();

    assert.equal((await sources.write('my_mod')).changed, false);

    writeFiles(modDir, { 'scripts/mods/my_mod/crate.lua': 'spawn("units/extra/crate")\n' });
    await sources.write('my_mod');

    assert.deepEqual(
        listed(),
        [...before, 'units/extra/crate.unit'].sort((a, b) => (a < b ? -1 : 1))
    );
    assert.equal(listed()[0], 'global.script_flow_nodes');
});

test('without the Content, a mod staged from source_dirs builds, and one that needs the Content says so', async () => {
    removeContent();
    writeFiles(modDir, { 'sources.txt': 'units/extra/crate.unit\n' });

    await sources.stage('my_mod', `${dir}/staging`);
    assert.equal(read(`${dir}/staging`, 'units/extra/crate.unit'), 'crate\n');

    writeFiles(modDir, { 'sources.txt': 'units/enemies/rat/rat.unit\n' });
    await assert.rejects(sources.stage('my_mod', `${dir}/staging`), /the Modding Tools Content wasn't found/);
});

test("staging writes bundle_stripping.sjson with the mod's packages as roots, in place of the mod's own", async () => {
    writeFiles(modDir, {
        'resource_packages/my_mod/my_mod.package': 'lua = []\n',
        'resource_packages/my_mod/extra.package': 'unit = []\n',
        'bundle_stripping.sjson': 'root_packages = false\n'
    });

    await sources.stage('my_mod', `${dir}/staging`);

    assert.match(
        read(`${dir}/staging`, 'bundle_stripping.sjson'),
        /\nroot_packages = \[\n\t"resource_packages\/my_mod\/extra"\n\t"resource_packages\/my_mod\/my_mod"\n\]\n$/
    );
});

test('root_packages in config.json replaces the roots, and false builds every package', async () => {
    writeFiles(modDir, {
        'resource_packages/my_mod/my_mod.package': 'lua = []\n',
        'config.json': '{ "root_packages": ["resource_packages/other"] }'
    });
    await sources.stage('my_mod', `${dir}/staging`);
    assert.match(
        read(`${dir}/staging`, 'bundle_stripping.sjson'),
        /root_packages = \[\n\t"resource_packages\/other"\n\]/
    );

    writeFiles(modDir, { 'config.json': '{ "root_packages": false }' });
    await sources.stage('my_mod', `${dir}/staging`);
    assert.match(read(`${dir}/staging`, 'bundle_stripping.sjson'), /root_packages = false\n$/);

    writeFiles(modDir, { 'config.json': '{ "root_packages": "resource_packages/other" }' });
    await assert.rejects(
        sources.stage('my_mod', `${dir}/staging`),
        /"root_packages" .* must be a list of package names/
    );
});

test("bundle_stripping.sjson isn't rewritten when it hasn't changed", async () => {
    writeFiles(modDir, { 'resource_packages/my_mod/my_mod.package': 'lua = []\n' });
    await sources.stage('my_mod', `${dir}/staging`);

    const file = `${dir}/staging/bundle_stripping.sjson`;
    const old = new Date(2000, 0, 1);
    fs.utimesSync(file, old, old);
    await sources.stage('my_mod', `${dir}/staging`);

    assert.equal(fs.statSync(file).mtime.getTime(), old.getTime());
});

test("only the engine's source types and the mod's Lua are scanned, not scripts or notes", async () => {
    writeFiles(modDir, {
        'scripts/mods/my_mod/my_mod.lua': '',
        'tools/convert.py': "LEVEL = 'units/enemies/rat/rat'\n",
        'README.md': 'Uses "units/extra/crate".\n',
        'levels/my_mod/my_level/world-1.level.backup': 'type = "units/extra/crate"\n'
    });
    await sources.write('my_mod');

    assert.ok(!listed().includes('units/enemies/rat/rat.unit'));
    assert.ok(!listed().includes('units/extra/crate.unit'));
    assert.ok(listed().includes('units/props/barrel/barrel.unit'), 'the level is still scanned');
});

test("a sound event in the mod's level lists the game bank that has it, but one only Lua names doesn't", async () => {
    writeFiles(content, {
        'wwise/project.wwise_metadata':
            'banks = {\n\tlevel_x = {\n\t\tevents = [ "Play_x" ]\n\t}\n\tlevel_y = {\n\t\tevents = [ "Play_y" ]\n\t}\n}\n',
        'wwise/level_x.wwise_dep': 'win32 = { banks = [ "wwise/level_x" ] }\n',
        'wwise/level_x.wwise_bank': 'bank',
        'wwise/level_y.wwise_dep': 'win32 = { banks = [ "wwise/level_y" ] }\n',
        'wwise/level_y.wwise_bank': 'bank'
    });
    writeFiles(modDir, {
        'levels/my_mod/my_level/world.level': 'type = "units/props/barrel/barrel"\nevent = "Play_x"\n',
        'scripts/mods/my_mod/sounds.lua': 'play("Play_y")\n'
    });

    await sources.write('my_mod');

    assert.ok(listed().includes('wwise/level_x.wwise_bank'));
    assert.ok(listed().includes('wwise/level_x.wwise_dep'));
    assert.ok(!listed().some(file => file.startsWith('wwise/level_y')));
});

test("a sound environment's ambient sound, named without Play_, lists the bank that has its event", async () => {
    const names = ['level_a', 'level_b', 'level_c'];
    const events = { level_a: 'Play_wind', level_b: 'Play_rain', level_c: 'Play_critter' };

    writeFiles(content, {
        'wwise/project.wwise_metadata': `banks = {\n${names
            .map(name => `\t${name} = {\n\t\tevents = [ "${events[name]}" ]\n\t}\n`)
            .join('')}}\n`,
        ...Object.fromEntries(names.map(name => [`wwise/${name}.wwise_bank`, 'bank']))
    });
    writeFiles(modDir, {
        'levels/my_mod/my_level/world.level':
            // The two forms the level editor writes
            'variable_values = {\n\tambient_sound_event = "wind"\n\taux_bus_name = "outside"\n}\n' +
            'Arguments = [\n\t{\n\t\tName = "AmbientSoundEvent"\n\t\tType = "string"\n\t\tVariable = {\n' +
            '\t\t\tClass = "Stingray.Flow.InVariableString"\n\t\t\tValue = "rain"\n\t\t}\n\t}\n]\n' +
            // Another name that would match an event
            'breed = "critter"\n'
    });

    await sources.write('my_mod');

    assert.ok(listed().includes('wwise/level_a.wwise_bank'));
    assert.ok(listed().includes('wwise/level_b.wwise_bank'));
    assert.ok(!listed().includes('wwise/level_c.wwise_bank'));
});

test('include_with_levels entries are listed and followed', async () => {
    writeFiles(modDir, {
        'config.json': JSON.stringify({ levels: {}, dependencies: { include_with_levels: ['units/extra/crate'] } })
    });

    await sources.write('my_mod');

    assert.ok(listed().includes('units/extra/crate.unit'));
    assert.ok(listed().includes('textures/crate_df.texture'));
});

test('sources.txt of a mod that uses no game files only lists the top-level files', async () => {
    writeFiles(modDir, {
        'levels/my_mod/my_level/world.level': 'nothing\n',
        'scripts/mods/my_mod/my_mod.lua': 'print("hi")\n'
    });

    await sources.write('my_mod');
    assert.deepEqual(listed(), ['global.script_flow_nodes']);
});

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import * as config from '../src/modules/config.js';
import * as modConfig from '../src/tools/mod_config.js';
import { makeTempDir, writeFiles, read, removeTempDir } from './helpers.js';

let dir, modDir;
beforeEach(() => {
    dir = makeTempDir();
    modDir = `${dir}/my_mod`;
    fs.mkdirSync(modDir);
    config.set('modsDir', dir);
});
afterEach(() => removeTempDir(dir));

test('a mod without config.json has empty sections', () => {
    assert.deepEqual(modConfig.read('my_mod'), {
        levels: {},
        soundbanks: {},
        links: {},
        ignored_dirs: [],
        dependencies: {
            bundle: false,
            externalize: false,
            include: [],
            include_with_levels: [],
            exclude: [],
            packages: []
        }
    });
});

test('missing sections are read as empty, and the others as they are', () => {
    writeFiles(modDir, { 'config.json': '{ "levels": { "my_level": {} } }' });

    assert.deepEqual(modConfig.read('my_mod'), {
        levels: { my_level: {} },
        soundbanks: {},
        links: {},
        ignored_dirs: [],
        dependencies: {
            bundle: false,
            externalize: false,
            include: [],
            include_with_levels: [],
            exclude: [],
            packages: []
        }
    });
});

test('create writes the empty sections once, with externalize on', () => {
    assert.equal(modConfig.create('my_mod'), true);
    assert.equal(
        read(modDir, 'config.json'),
        '{\n\t"levels": {},\n\t"soundbanks": {},\n\t"links": {},\n\t"ignored_dirs": [],\n\t"dependencies": {\n\t\t"bundle": false,\n' +
            '\t\t"externalize": true,\n\t\t"include": [],\n\t\t"include_with_levels": [],\n\t\t"exclude": [],\n' +
            '\t\t"packages": []\n\t}\n}\n'
    );

    writeFiles(modDir, { 'config.json': '{ "levels": { "kept": {} } }' });
    assert.equal(modConfig.create('my_mod'), false);
    assert.deepEqual(modConfig.read('my_mod').levels, { kept: {} });
});

test('write and read give back the same config', () => {
    const settings = {
        levels: { a: {}, b: {} },
        soundbanks: { beeps: {} },
        links: { units: {} },
        ignored_dirs: ['art'],
        dependencies: {
            bundle: true,
            externalize: true,
            include: [],
            include_with_levels: ['units/props/barrel_01'],
            exclude: ['units/**'],
            packages: ['resource_packages/levels/inn']
        }
    };

    modConfig.write('my_mod', settings);
    assert.deepEqual(modConfig.read('my_mod'), settings);
});

test('links must be an object with folders', () => {
    writeFiles(modDir, { 'config.json': '{ "links": { "units": {}, "materials": {} } }' });
    assert.deepEqual(modConfig.links('my_mod'), ['units', 'materials']);

    writeFiles(modDir, { 'config.json': '{ "links": "units" }' });
    assert.throws(() => modConfig.links('my_mod'), /"links" in ".*config\.json" must be an object with folders/);
});

test('links can be the list vmb 2.0.0 wrote', () => {
    writeFiles(modDir, { 'config.json': '{ "links": ["units", "materials"] }' });
    assert.deepEqual(modConfig.links('my_mod'), ['units', 'materials']);
    assert.deepEqual(modConfig.read('my_mod').links, { units: {}, materials: {} });

    writeFiles(modDir, { 'config.json': '{ "links": [] }' });
    assert.deepEqual(modConfig.links('my_mod'), []);
    assert.deepEqual(modConfig.read('my_mod').links, {});
});

test('ignored_dirs are absolute, and must be a list of folders', () => {
    writeFiles(modDir, { 'config.json': '{ "ignored_dirs": ["art", "docs/drafts"] }' });
    assert.deepEqual(modConfig.ignoredDirs('my_mod'), [`${modDir}/art`, `${modDir}/docs/drafts`]);

    writeFiles(modDir, { 'config.json': '{ "ignored_dirs": "art" }' });
    assert.throws(() => modConfig.ignoredDirs('my_mod'), /must be a list of folders/);
});

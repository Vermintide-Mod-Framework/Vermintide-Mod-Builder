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
        ignored_dirs: [],
        generate: {
            include: [],
            ignore: [],
            packages: [],
            levels_package: [],
            externalize_dependencies: false,
            bundle_dependencies: false
        }
    });
});

test('missing sections are read as empty, and the others as they are', () => {
    writeFiles(modDir, { 'config.json': '{ "levels": { "my_level": {} } }' });

    assert.deepEqual(modConfig.read('my_mod'), {
        levels: { my_level: {} },
        soundbanks: {},
        ignored_dirs: [],
        generate: {
            include: [],
            ignore: [],
            packages: [],
            levels_package: [],
            externalize_dependencies: false,
            bundle_dependencies: false
        }
    });
});

test('create writes the empty sections once', () => {
    assert.equal(modConfig.create('my_mod'), true);
    assert.equal(
        read(modDir, 'config.json'),
        '{\n\t"levels": {},\n\t"soundbanks": {},\n\t"ignored_dirs": [],\n\t"generate": {\n\t\t"include": [],\n' +
            '\t\t"ignore": [],\n\t\t"packages": [],\n\t\t"levels_package": [],\n\t\t"externalize_dependencies": false,\n' +
            '\t\t"bundle_dependencies": false\n\t}\n}\n'
    );

    writeFiles(modDir, { 'config.json': '{ "levels": { "kept": {} } }' });
    assert.equal(modConfig.create('my_mod'), false);
    assert.deepEqual(modConfig.read('my_mod').levels, { kept: {} });
});

test('write and read give back the same config', () => {
    const settings = {
        levels: { a: {}, b: {} },
        soundbanks: { beeps: {} },
        ignored_dirs: ['art'],
        generate: {
            include: [],
            ignore: ['units/**'],
            packages: ['resource_packages/levels/inn'],
            levels_package: ['units/props/barrel_01'],
            externalize_dependencies: true,
            bundle_dependencies: true
        }
    };

    modConfig.write('my_mod', settings);
    assert.deepEqual(modConfig.read('my_mod'), settings);
});

test('ignored_dirs are absolute, and must be a list of folders', () => {
    writeFiles(modDir, { 'config.json': '{ "ignored_dirs": ["art", "docs/drafts"] }' });
    assert.deepEqual(modConfig.ignoredDirs('my_mod'), [`${modDir}/art`, `${modDir}/docs/drafts`]);

    writeFiles(modDir, { 'config.json': '{ "ignored_dirs": "art" }' });
    assert.throws(() => modConfig.ignoredDirs('my_mod'), /must be a list of folders/);
});

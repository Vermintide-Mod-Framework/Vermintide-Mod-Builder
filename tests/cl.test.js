import { test } from 'node:test';
import assert from 'node:assert/strict';

import * as cl from '../src/modules/cl.js';

test("a flag before the mod name doesn't take the name as its value", () => {
    cl.init(['build', '--clean', 'my_mod', '-e', 'other_mod']);

    assert.equal(cl.get('clean'), true);
    assert.equal(cl.get('e'), true);
    assert.deepEqual(cl.get('_'), ['build', 'my_mod', 'other_mod']);
});

test("flags that aren't given are undefined, so .vmbrc values apply", () => {
    cl.init(['build', 'my_mod']);

    assert.equal(cl.get('e', 'ignore-errors', 'ignore-build-errors'), undefined);
    assert.equal(cl.get('use-fallback'), undefined);
});

test('--no-x is a flag of its own, and flags with values still take them', () => {
    cl.init(['watch', '--no-build', 'my_mod', '-f', 'mods', '--actions', 'sync,build', '--id=5']);

    assert.equal(cl.get('no-build'), true);
    assert.equal(cl.get('build'), undefined);
    assert.equal(cl.get('f'), 'mods');
    assert.equal(cl.get('actions'), 'sync,build');
    assert.equal(cl.get('id'), 5);
    assert.deepEqual(cl.get('_'), ['watch', 'my_mod']);
});

test('aliases give the same value as the name they belong to', () => {
    cl.init(['create', 'my_mod', '-t', 'My Mod', '-c', 'bundleBeta', '--desc', 'Hi']);

    assert.equal(cl.get('title'), 'My Mod');
    assert.equal(cl.get('content'), 'bundleBeta');
    assert.equal(cl.get('description'), 'Hi');
});

test('flags a command does not take are listed as typed', () => {
    cl.init(['build', 'my_mod', '--clen', '-ex', '--folder=mods', '--', '--after']);

    assert.deepEqual(cl.unknownFlags('build'), ['--clen', '-x']);
    assert.deepEqual(cl.unknownFlags('config'), []);
});

test('mod names that look like numbers stay strings', () => {
    cl.init(['build', '123']);

    assert.deepEqual(cl.get('_'), ['build', '123']);
});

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

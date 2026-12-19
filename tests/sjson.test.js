import { test } from 'node:test';
import assert from 'node:assert/strict';

import * as sjson from '../src/lib/sjson.js';

test('parse reads the top level, lists, objects, comments and bare keys', () => {
    const text =
        '// A package\nmod = [\n\t"my_mod"\n]\n\n/* lua = [ "not/this" ] */\nlua = [ "a/*", "b" "c" ]\n' +
        'IGNORE_DEPENDENCIES = true\n"quoted key": { x = 1, y: -2.5 z = null }\nempty = []\n';

    assert.deepEqual(sjson.parse(text), {
        mod: ['my_mod'],
        lua: ['a/*', 'b', 'c'],
        IGNORE_DEPENDENCIES: true,
        'quoted key': { x: 1, y: -2.5, z: null },
        empty: []
    });
});

test('parse reads escapes in strings', () => {
    assert.deepEqual(sjson.parse('a = "say \\"hi\\"\\n"'), { a: 'say "hi"\n' });
});

test("parse names the line of what it can't read", () => {
    assert.throws(() => sjson.parse('a = [\n"b"\n'), /A list has no closing \] on line 3/);
    assert.throws(() => sjson.parse('a = [ "b" ]\nc [ ]'), /"c" has no = after it on line 2/);
    assert.throws(() => sjson.parse('/* never closed'), /A \/\* comment has no \*\//);
});

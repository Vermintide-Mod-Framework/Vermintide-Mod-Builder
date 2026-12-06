import { test } from 'node:test';
import assert from 'node:assert/strict';

import * as libconfig from '../src/lib/libconfig.js';

test('reads a .cfg the uploader wrote', () => {
    const settings = libconfig.parse(
        'title = "My Mod";\n' +
            'description = "Line one.\\n\\n[b]Note:[/b] a \\"quoted\\" word.";\n' +
            'preview = "item_preview.png";\n' +
            'content = "bundleV2";\n' +
            'language = "english";\n' +
            'visibility = "friends";\n' +
            'published_id = 3848240563L;\n' +
            'apply_for_sanctioned_status = false;\n' +
            'tags = [ ];\n'
    );

    assert.deepEqual(settings, {
        title: 'My Mod',
        description: 'Line one.\n\n[b]Note:[/b] a "quoted" word.',
        preview: 'item_preview.png',
        content: 'bundleV2',
        language: 'english',
        visibility: 'friends',
        published_id: 3848240563n,
        apply_for_sanctioned_status: false,
        tags: []
    });
});

test('64-bit numbers stay exact', () => {
    assert.equal(libconfig.parse('id = 9223372036854775807L;').id, 9223372036854775807n);
});

test('reads every kind of value, separator and comment', () => {
    const settings = libconfig.parse(
        '# a comment\n' +
            'a : 12, // another\n' +
            'b = -0x1F;\n' +
            '/* a comment\n over lines */\n' +
            'c = 1.5; d = .5; e = 2e3; f = -1.25e-2;\n' +
            'g = TRUE;\n' +
            'h = "one" " two"\n' +
            '  "three";\n' +
            'i = [ "x", "y" ];\n' +
            'j = ( 1, "two", { k = 3; } );\n' +
            'l = { m = "\\x41\\t"; n = [ 1L, 2L ]; };\n'
    );

    assert.deepEqual(settings, {
        a: 12n,
        b: -31n,
        c: 1.5,
        d: 0.5,
        e: 2000,
        f: -0.0125,
        g: true,
        h: 'one twothree',
        i: ['x', 'y'],
        j: [1n, 'two', { k: 3n }],
        l: { m: 'A\t', n: [1n, 2n] }
    });
});

test('names any setting may have, like constructor, are kept as settings', () => {
    assert.deepEqual(libconfig.parse('constructor = 1;'), { constructor: 1n });
});

test('invalid text throws with the line', () => {
    assert.throws(() => libconfig.parse('a = 1;\na = 2;'), /"a" is set twice on line 2/);
    assert.throws(() => libconfig.parse('a = 1;\n\nb 2;'), /Expected = after "b" on line 3/);
    assert.throws(() => libconfig.parse('a = ;'), /Expected a value on line 1/);
    assert.throws(() => libconfig.parse('a = "\\q";'), /Unknown escape \\q/);
    assert.throws(() => libconfig.parse('a = [1, 2;'), /Expected , or \]/);
    assert.throws(() => libconfig.parse('a = { b = 1;'), /Expected }/);
    assert.throws(() => libconfig.parse('a = 12abc;'), /Expected a value/);
    assert.throws(() => libconfig.parse('a = 1;\n}'), /Expected a setting name on line 2/);
    assert.throws(() => libconfig.parse('/* open'), /Unclosed \/\* comment/);
    assert.throws(() => libconfig.parse('@include "other.cfg"'), /@include isn't supported/);
});

test('stringify writes what parse reads back the same', () => {
    const settings = {
        title: 'The "Big" Mod\n',
        published_id: 3848240563n,
        small: -12n,
        ratio: 2,
        half: 0.5,
        on: false,
        tags: ['a', 'b'],
        none: [],
        mixed: [1n, 'two', { three: 3n }],
        group: { inner: { deep: 'yes' } }
    };
    const text = libconfig.stringify(settings);

    assert.match(text, /^title = "The \\"Big\\" Mod\\n";\npublished_id = 3848240563L;\nsmall = -12;\nratio = 2\.0;/);
    assert.match(text, /tags = \[ "a", "b" \];\nnone = \[ \];\nmixed = \( 1, "two", \{\n\tthree = 3;\n\} \);/);
    assert.deepEqual(libconfig.parse(text), { ...settings, ratio: 2 });
});

test("stringify refuses what libconfig can't hold", () => {
    assert.throws(() => libconfig.stringify({ 'bad name': 1n }), /"bad name" can't be a setting name/);
    assert.throws(() => libconfig.stringify({ a: null }), /can't be written/);
    assert.throws(() => libconfig.stringify({ a: Infinity }), /can't be written/);
});

test('quote escapes what libconfig needs, and parse reads it back', () => {
    const text = 'a "quote", a \\ backslash,\r\n\ttabs\f and \x01 control';

    assert.equal(libconfig.quote('say "hi"\n'), '"say \\"hi\\"\\n"');
    assert.equal(libconfig.parse(`value = ${libconfig.quote(text)};`).value, text);
});

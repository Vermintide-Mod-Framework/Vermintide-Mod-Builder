import { test } from 'node:test';
import assert from 'node:assert/strict';

import { checkVisibility } from '../src/tools/uploader.js';

test("the uploader's visibilities and keep_as_is are allowed", () => {
    for (const visibility of ['public', 'friends', 'private', 'keep_as_is']) {
        assert.doesNotThrow(() => checkVisibility(visibility, 'test'));
    }
});

test('any other visibility is an error, as the uploader would ignore it', () => {
    assert.throws(
        () => checkVisibility('unlisted', '-v'),
        /Visibility "unlisted" in -v must be one of: public, friends, private, keep_as_is/
    );
});

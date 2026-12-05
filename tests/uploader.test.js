const { test } = require('node:test');
const assert = require('node:assert/strict');

const { checkVisibility } = require('../scripts/tools/uploader');

test('the uploader\'s visibilities and keep_as_is are allowed', () => {
    for (let visibility of ['public', 'friends', 'private', 'keep_as_is']) {
        assert.doesNotThrow(() => checkVisibility(visibility, 'test'));
    }
});

test('any other visibility is an error, as the uploader would ignore it', () => {
    assert.throws(() => checkVisibility('unlisted', '-v'),
        /Visibility "unlisted" in -v must be one of: public, friends, private, keep_as_is/);
});

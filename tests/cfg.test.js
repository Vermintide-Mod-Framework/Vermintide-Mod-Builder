import { test } from 'node:test';
import assert from 'node:assert/strict';

import * as cfg from '../src/modules/cfg.js';

const CFG = [
    'title = "My Mod";',
    'description = "A mod; with a semicolon";',
    'content = "bundleV2";',
    'visibility = "private";',
    'published_id = 3851226998L;',
    'tags = [ ];'
].join('\n');

test('getValue reads strings and numbers, and null for keys that are missing', () => {
    assert.equal(cfg.getValue(CFG, 'title', 'string'), 'My Mod');
    assert.equal(cfg.getValue(CFG, 'description', 'string'), 'A mod; with a semicolon');
    assert.equal(cfg.getValue(CFG, 'published_id', 'number'), '3851226998');
    assert.equal(cfg.getValue(CFG, 'language', 'string'), null);
});

test('getMappedValue reads vmb names, and throws for missing values', () => {
    assert.equal(cfg.getMappedValue('itemV2.cfg', CFG, 'bundleDir'), 'bundleV2');
    assert.throws(() => cfg.getMappedValue('itemV2.cfg', CFG, 'itemPreview'), /No 'preview' value specified/);
});

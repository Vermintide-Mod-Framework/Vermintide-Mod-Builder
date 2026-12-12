import { test } from 'node:test';
import assert from 'node:assert/strict';

import { pickActions, startActions } from '../src/tasks/watch.js';

test('watch generates, then builds', () => {
    assert.deepEqual(
        pickActions(() => false),
        ['generate', 'build']
    );
});

test('--no-generate and --no-build take an action out', () => {
    assert.deepEqual(
        pickActions(action => action === 'build'),
        ['generate']
    );
    assert.deepEqual(
        pickActions(action => action === 'generate'),
        ['build']
    );
});

test('both turned off is an error', () => {
    assert.throws(() => pickActions(() => true), /Leave out --no-generate or --no-build/);
});

test('--no-initial-generate and --no-initial-build skip an action when watch starts', () => {
    assert.deepEqual(
        startActions(['generate', 'build'], action => action === 'build'),
        ['generate']
    );
    assert.deepEqual(
        startActions(['build'], action => action === 'generate'),
        ['build']
    );
});

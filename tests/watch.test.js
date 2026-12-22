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

test('with both turned off, watch runs no actions and only makes the links', () => {
    assert.deepEqual(
        pickActions(() => true),
        []
    );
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

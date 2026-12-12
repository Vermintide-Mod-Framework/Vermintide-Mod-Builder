import { test } from 'node:test';
import assert from 'node:assert/strict';

import { pickActions, startActions } from '../src/tasks/watch.js';

test('watch syncs, then builds', () => {
    assert.deepEqual(
        pickActions(() => false),
        ['sync', 'build']
    );
});

test('--no-sync and --no-build take an action out', () => {
    assert.deepEqual(
        pickActions(action => action === 'build'),
        ['sync']
    );
    assert.deepEqual(
        pickActions(action => action === 'sync'),
        ['build']
    );
});

test('both turned off is an error', () => {
    assert.throws(() => pickActions(() => true), /Leave out --no-sync or --no-build/);
});

test('--no-initial-sync and --no-initial-build skip an action when watch starts', () => {
    assert.deepEqual(
        startActions(['sync', 'build'], action => action === 'build'),
        ['sync']
    );
    assert.deepEqual(
        startActions(['build'], action => action === 'sync'),
        ['build']
    );
});

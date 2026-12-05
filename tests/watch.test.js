import { test } from 'node:test';
import assert from 'node:assert/strict';

import { listedActions, pickActions } from '../src/tasks/watch.js';

const NONE_OFF = () => false;

test('the actions run in a fixed order, whatever order they are listed in', () => {
    assert.deepEqual(pickActions(['refresh', 'build', 'sync', 'resolve'], NONE_OFF), [
        'sync',
        'resolve',
        'build',
        'refresh'
    ]);
    assert.deepEqual(pickActions(['refresh', 'sync'], NONE_OFF), ['sync', 'refresh']);
});

test('--actions replaces watch_actions, and --no-<action> still applies to it', () => {
    const config = ['sync', 'resolve', 'build', 'refresh'];

    assert.deepEqual(listedActions(undefined, config), config);
    assert.deepEqual(listedActions('refresh, build', config), ['refresh', 'build']);
    assert.deepEqual(
        pickActions(listedActions('build,refresh', config), action => action === 'refresh'),
        ['build']
    );
    assert.throws(() => listedActions(true, config), /--actions needs a list/);
});

test('--no-<action> takes an action out', () => {
    const off = action => action === 'build' || action === 'resolve';

    assert.deepEqual(pickActions(['sync', 'resolve', 'build', 'refresh'], off), ['sync', 'refresh']);
});

test("an unknown action, a list that isn't one, and every action off are errors", () => {
    assert.throws(() => pickActions(['build', 'jump'], NONE_OFF), /Unknown watch action "jump"/);
    assert.throws(() => pickActions('build', NONE_OFF), /must be a list/);
    assert.throws(() => pickActions(['build'], () => true), /Every watch action is turned off/);
});

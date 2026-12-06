import { test } from 'node:test';
import assert from 'node:assert/strict';

import { vmb } from '../src/vmb.js';

// Runs vmb and returns its exit code and what it printed, by console method
async function run(args, t) {
    const printed = { log: [], warn: [], error: [] };

    for (const method of Object.keys(printed)) {
        t.mock.method(console, method, (...values) => printed[method].push(values.join(' ')));
    }

    const exitCode = await vmb(args);
    t.mock.restoreAll();
    return { exitCode, printed };
}

test('-g 1 and --game 1 are errors that point to vmb 1', async t => {
    for (const args of [
        ['build', 'my_mod', '-g', '1'],
        ['build', 'my_mod', '--game', '1']
    ]) {
        const { exitCode, printed } = await run(args, t);

        assert.equal(exitCode, 1);
        assert.match(
            printed.error.join('\n'),
            /For Vermintide 1, use vmb 1\.9\.1: https:\/\/github\.com\/.*\/releases\/tag\/1\.9\.1/
        );
    }
});

test('-g 2 is deprecated, and the command still runs', async t => {
    const { exitCode, printed } = await run(['help', '-g', '2'], t);

    assert.equal(exitCode, 0);
    assert.deepEqual(printed.warn, [
        '-g and --game are deprecated: vmb only supports Vermintide 2 since v2.0.0. Leave them out.'
    ]);
    assert.match(printed.log.join('\n'), /^Usage:/);
});

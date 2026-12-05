// The end-to-end test: creates, builds, publishes and uploads a mod named test through Steam. pnpm test:steam runs it.

import * as pfs from './src/lib/pfs.js';
import { vmb } from './src/vmb.js';

const config = {};

await cleanup();

await runTest('create', ['create', 'test']);
await runTest('build', ['build', 'test']);
await runTest('publish', ['publish', 'test', '-g', '1']);
await runTest('config', ['config', '--game', '1']);
await runTest('upload 1', ['upload', 'test']);
await runTest('reset', ['config', '--reset']);
await runTest('upload 2', ['upload', 'test']);

console.log(`Succesfully finished all tests`);

await cleanup();

async function cleanup() {
    await pfs.deleteDirectory('mods/test').catch(() => { });
}

async function runTest(name, params) {
    console.log(`Running test '${name}' with params "${params.join(' ')}"`);

    const { exitCode } = await vmb([...params, '--cwd', '--debug'], config);

    if (exitCode) {
        console.error(`Failed test '${name}' with code ${exitCode}`);
        await cleanup();
        process.exit(exitCode);
    }

    console.log(`Succesfully finished test '${name}'\n`);
}

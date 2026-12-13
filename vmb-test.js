// pnpm test:steam: creates, builds and uploads a mod named test, then shows its info. Needs Steam.

import * as pfs from './src/lib/pfs.js';
import { vmb } from './src/vmb.js';

const config = {};

await cleanup();

await runTest('create', ['create', 'test']);
await runTest('build', ['build', 'test']);
await runTest('upload', ['upload', 'test', '-n', 'vmb test']);
await runTest('info', ['info', 'test']);

console.log(`Succesfully finished all tests`);

await cleanup();

async function cleanup() {
    await pfs.deleteDirectory('mods/test').catch(() => {});
}

async function runTest(name, params) {
    console.log(`Running test '${name}' with params "${params.join(' ')}"`);

    const exitCode = await vmb([...params, '--cwd', '--debug'], config);

    if (exitCode) {
        console.error(`Failed test '${name}' with code ${exitCode}`);
        await cleanup();
        process.exit(exitCode);
    }

    console.log(`Succesfully finished test '${name}'\n`);
}

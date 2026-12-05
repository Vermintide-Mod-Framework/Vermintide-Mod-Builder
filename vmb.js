import { vmb } from './src/vmb.js';

const { exitCode, finished } = await vmb(process.argv.slice(2));

if (finished) {
    process.exit(exitCode);
} else {
    process.exitCode = exitCode;
}

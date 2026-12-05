import { vmb } from './src/vmb.js';

const { exitCode, finished } = await vmb(process.argv);

if (finished) {
    process.exit(exitCode);
} else {
    process.exitCode = exitCode;
}

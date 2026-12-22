import { vmb } from './src/vmb.js';

// Node exits once nothing is left running. vmb watch keeps running through its file watchers.
process.exitCode = await vmb(process.argv.slice(2));

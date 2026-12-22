import * as cl from './modules/cl.js';

// All of vmb's output goes through here. An Error prints its message, or its stack with --debug. Anything else
// prints as console would print it.
function print(func, args) {
    const [first] = args;

    if (args.length === 1 && first?.stack) {
        func.call(console, cl.get('debug') ? first.stack : first.message);
    } else {
        func.apply(console, args);
    }
}

export function error(...args) {
    print(console.error, args);
}

export function warn(...args) {
    print(console.warn, args);
}

export function log(...args) {
    print(console.log, args);
}

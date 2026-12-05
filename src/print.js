import * as cl from './modules/cl.js';

function print(error, func) {

    // If this isn't an error, just print it as is
    if (!error.stack) {
        func.call(console, error.message ?? error);
        return;
    }

    // Print error stack if in debug mode, otherwise print just the message
    func.call(console, cl.get('debug') ? error.stack : error.message);
}

export function error(message) {
    print(message, console.error);
}

export function warn(message) {
    print(message, console.warn);
}

export function log(message) {
    print(message, console.log);
}

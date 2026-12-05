import watch from 'glob-watcher';
import debounceHashed from 'debounce-hashed';

// Watches glob, calling cb once a changed file has had no more changes for debounceTimeout
export default function debouncedWatch(glob, opts, cb) {
    if (typeof opts === 'function') {
        cb = opts;
        opts = {};
    }

    opts = { debounceTimeout: 100, debounceImmediate: false, ...opts };
    cb ??= () => { };

    return watch(glob, opts, debounceHashed(cb, vinylFile => vinylFile.path, opts.debounceTimeout, opts.debounceImmediate));
}
